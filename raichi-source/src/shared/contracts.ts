export type Section = 'home' | 'profiles' | 'accounts' | 'bedrock' | 'discover' | 'servers' | 'skins' | 'screenshots' | 'client' | 'store' | 'mission' | 'settings';
import type {CurseForgeRequests} from './curseforge-contracts';
export interface RequestMap extends CurseForgeRequests {}
export interface Bridge {onCompanionChanged?(listener:()=>void):()=>void}
export interface RequestMap {'companion:awareness':{input:import('./companion-awareness').CompanionAwarenessInput;output:{accepted:true}};'performance:analyze':{input:{profileId:string};output:import('./performance-advice').PerformanceAdvice};'performance:applyRam':{input:{profileId:string;checkedAt:string};output:import('./performance-advice').PerformanceCommit};'performance:undoRam':{input:{profileId:string;receipt:string};output:import('./performance-advice').MemoryBudget}}
export type ContentKind = 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'schematics' | 'config' | 'screenshots';
import type {ContentTransferRequests} from './content-transfer';
export interface RequestMap extends ContentTransferRequests {}
import type {ProfileGroupCatalog,ProfileGroupMoveInput,ProfileGroupReorderInput} from './profile-groups';
import type {RecoveryReview,RecoveryList,RecoveryResult} from './world-recovery';
import type {ModpackFormat,ModpackReview,ModpackImportInput,ModpackJob} from './modpacks';
import type {ResourcePackOrderList} from './resource-pack-order';
import type {LaunchEnvironment,LaunchHook,RuntimePresetLibrary} from './launch-extras';
import type {LookCape,LookLibrary,LookHistory,LookApplyResult} from './looks';
import type {MediaSource,MediaPreview,MediaEdit,MediaExportInput,MediaExportResult} from './media';
import type {VideoEdit,VideoSource,VideoToolsStatus,VideoExportStatus,MediaProjectLibrary,ImageProjectInput,VideoProjectInput,OpenMediaProject} from './media-projects';
import type {StorageReview,StorageCleanupInput,StorageCleanupResult} from './storage';
import type {MusicLibrary,MusicImportResult,MusicSettings} from './music';
import type {CatalogDataPackPlan,CatalogDataPackResult} from './catalog-datapacks';
import type {WorldExportReview,WorldExportResult} from './world-export';
import type {WorldQuickPlaySupport} from './world-quick-play';
export interface RequestMap {
 'worldCreation:support':{input:{profileId:string};output:import('./world-creation').WorldCreationSupport};
 'worldCreation:start':{input:{profileId:string;playerName:string;settings:import('./world-creation').WorldCreationDraft};output:GameSession};
}
import type {LauncherLifecyclePreferences,LauncherLifecycleStatus,LoginStartupMode,LoginStartupStatus} from './launcher-lifecycle';
import type {NotificationPolicy,NotificationFeed} from './notifications';
export interface Preferences {notificationPolicy:NotificationPolicy}
import type{ArtworkChoice,ArtworkItem,ArtworkTarget}from'./artwork';
export interface Preferences {homeArtwork:ArtworkChoice|null}
export interface Preferences {uiLocale:import('./locale').LauncherLocale;uiScale:number}
export interface Preferences {welcomeTutorial?:'pending'|'complete'}
export interface Profile {artwork?:ArtworkChoice}
export interface RequestMap {
 'artwork:list':{input:void;output:ArtworkItem[]};
 'artwork:import':{input:void;output:ArtworkItem|undefined};
 'artwork:image':{input:{id:string};output:string};
 'artwork:update':{input:{id:string;fields:{name?:string;favorite?:boolean}};output:ArtworkItem};
 'artwork:assign':{input:{target:ArtworkTarget;choice:ArtworkChoice|null};output:void};
 'artwork:remove':{input:{id:string};output:void};
}
export interface Preferences {homeLife?:boolean;homeGreetings?:boolean;homeVoice?:boolean}
export interface Preferences {uiFont?:import('./appearance-choices').LauncherFont;uiAccent?:import('./appearance-choices').LauncherAccent;motionStyle?:import('./appearance-choices').MotionStyle}
export interface RequestMap {'character:greeting':{input:{index:number;personal?:boolean};output:{available:boolean;audio?:string;message?:string}}}
export interface RequestMap {
 'companion:status':{input:void;output:import('./companion').CompanionStatus};
 'companion:install':{input:void;output:import('./companion').CompanionStatus};
 'companion:cancel':{input:void;output:import('./companion').CompanionStatus};
 'companion:chat':{input:import('./companion').CompanionChatInput;output:import('./companion').CompanionTurn};
 'companion:greet':{input:{trigger:'click'|'idle'};output:import('./companion').CompanionTurn};
 'companion:settings':{input:import('./companion').CompanionSettingsInput;output:import('./companion').CompanionStatus};
 'companion:clearMemory':{input:void;output:import('./companion').CompanionStatus};
 'companion:chooseStorage':{input:void;output:import('./companion').CompanionStatus};
 'companion:speak':{input:{turnId:string};output:{available:boolean;audio?:string;message?:string}};
}
export interface Profile {
  id: string; name: string; version: string; loader: string; group: string; favorite: boolean;
  /** Adjustments made while reading an older launcher; the original files remain unchanged. */
  importNotes?:string[];
  gameDirectory: string; folderName: string; source: 'existing' | 'new'; client: boolean; lastPlayed?: string; playtime: number; launch?:LaunchSettings;
  previousSharedDirectory?: string;
  /** Offline account display options; version and loader profiles remain separate launcher entries. */
  avatarData?: string; priority?: number;
  /** Shared profiles use the linked Minecraft folder; explicitly separate profiles keep their own content. */
  shareContent?:boolean;
  /** New independent and imported portable profiles retain an isolated game folder. */
  privateContent?:boolean;
  /** Independent profiles keep options local; older imported profiles retain their existing behavior. */
  independentSettings?:boolean;
  /** Keep this instance's keybindings separate from the shared keybinding library. */
  independentControls?:boolean;
  playstyle?:import('./playstyles').PlaystyleMembership;
  activePlaystyleId?:string;
}
export interface ProfileArchiveReview {ticket:string;name:string;version:string;loader:string;files:number;bytes:number}
export interface RequestMap {
 'playstyles:create':{input:import('./playstyles').PlaystyleCreateInput;output:Profile};
 'playstyles:select':{input:{parentId:string;profileId:string};output:Profile};
 'playstyles:reviewInstall':{input:{profileId:string};output:import('./playstyles').PlaystyleInstallReview};
 'playstyles:install':{input:{ticket:string};output:DownloadJob};
 'playstyles:finish':{input:{profileId:string};output:Profile};
 'playstyles:openFolder':{input:{profileId:string};output:void};
 'components:list':{input:{profileId:string};output:import('./custom-components').CustomComponent[]};
 'components:review':{input:{profileId:string};output:import('./custom-components').CustomComponentReview|undefined};
 'components:install':{input:{ticket:string};output:import('./custom-components').CustomComponent[]};
 'components:setEnabled':{input:{profileId:string;id:string;enabled:boolean};output:import('./custom-components').CustomComponent[]};
 'components:remove':{input:{profileId:string;id:string};output:import('./custom-components').CustomComponent[]};
 'components:close':{input:{ticket:string};output:void};
 'legacyMigration:review':{input:undefined;output:import('./legacy-migration').LegacyMigrationReview|undefined};
 'legacyMigration:apply':{input:import('./legacy-migration').LegacyMigrationInput;output:import('./legacy-migration').LegacyMigrationResult};
 'legacyMigration:close':{input:{ticket:string};output:void};
 'externalImport:review':{input:import('./external-launcher-import').ExternalImportChoice;output:import('./external-launcher-import').ExternalImportReview|undefined};
 'externalImport:apply':{input:import('./external-launcher-import').ExternalImportInput;output:import('./external-launcher-import').ExternalImportResult};
 'externalImport:close':{input:{ticket:string};output:void};
 'profileDirectory:review':{input:{profileId:string;mode:import('./profile-directory').ProfileDirectoryMode};output:import('./profile-directory').ProfileDirectoryReview|undefined};
 'profileDirectory:apply':{input:{ticket:string};output:import('./profile-directory').ProfileDirectoryResult};
 'profileDirectory:close':{input:{ticket:string};output:void};
 'profileDuplication:review':{input:import('./profile-duplication').ProfileDuplicationInput;output:import('./profile-duplication').ProfileDuplicationReview};
 'profileDuplication:apply':{input:{ticket:string};output:Profile};
 'profileDuplication:close':{input:{ticket:string};output:void};
 'profiles:independentControls':{input:{profileId:string;enabled:boolean};output:Profile};
 'profiles:shareSavedKeybinds':{input:{profileId:string};output:number};
 'profiles:keybindBackups':{input:void;output:{kind:'manual'|'previous';source:string;created:string;count:number}[]};
 'profiles:restoreKeybinds':{input:{kind:'manual'|'previous'};output:number};
 'externalTools:verifyToolscreen':{input:void;output:{version:string;fileName:string;sha256:string}|undefined};
 'externalTools:downloadToolscreen':{input:void;output:{version:string;fileName:string;sha256:string}|undefined};
 'externalTools:toolScreenRelease':{input:void;output:void};
 'externalTools:openProjector':{input:{profileId:string};output:void};
 'syncSets:list':{input:void;output:import('./sync-sets').SyncSetCatalog};
 'syncSets:save':{input:{draft:import('./sync-sets').SyncSetDraft;id?:string;revision:string};output:import('./sync-sets').SyncSetCatalog};
 'syncSets:remove':{input:{id:string;revision:string};output:import('./sync-sets').SyncSetCatalog};
 'syncSets:review':{input:{id:string};output:import('./sync-sets').SyncSetReview};
 'syncSets:apply':{input:{ticket:string;replaceIds:string[]};output:import('./sync-sets').SyncSetResult};
 'syncSets:close':{input:{ticket:string};output:void};
 'syncSets:openBackups':{input:{profileId:string};output:void};
 'dataLocation:status':{input:void;output:import('./data-location').DataLocationStatus};
 'dataLocation:review':{input:void;output:import('./data-location').DataLocationReview|undefined};
 'dataLocation:copy':{input:{ticket:string};output:import('./data-location').DataLocationStatus};
 'dataLocation:activate':{input:{ticket:string};output:void};
 'dataLocation:close':{input:{ticket:string};output:void};
}
export type UpdateFolder='mods'|'resourcepacks'|'shaderpacks';
export interface InstalledContentUpdate {id:string;folder:UpdateFolder;file:string;title:string;current:string;latest:string;disabled:boolean;bytes:number}
export interface InstalledUpdatePlan {id:string;profileId:string;profileName:string;version:string;loader:string;expires:string;updates:InstalledContentUpdate[];preserved:{folder:UpdateFolder;file:string;reason:string}[];current:number;warnings:string[];totalBytes:number}
export interface WorldDataPack {id:string;name:string;description:string;format:string;enabled:boolean;configured:boolean;valid:boolean;issue?:string}
export interface WorldDataPackList {revision:string;worldId:string;packs:WorldDataPack[];builtins:{id:string;enabled:boolean}[];missing:{id:string;enabled:boolean}[];warnings:string[]}
export interface LaunchSettings { memoryMb:number;minMemoryMb:number;width:number;height:number;javaPath:string;loaderVersion:string;playerName:string;jvmArguments:string[];fullscreen?:boolean;environment?:LaunchEnvironment[];beforeLaunch?:LaunchHook;afterExit?:LaunchHook;garbageCollector?:import('./java-controls').GarbageCollector;processWrapper?:import('./java-controls').ProcessWrapper }
export type LaunchState='checking'|'resolving'|'preparing'|'starting'|'running'|'exited'|'failed'|'canceled';
export type LaunchFailureKind='native-memory'|'heap-memory'|'graphics-memory'|'graphics-api'|'windows-hang'|'windows-native-crash';
export interface GameSession { id:string;profileId:string;profileName:string;playerName?:string;state:LaunchState;stage:string;completed:number;total:number;downloadedBytes:number;started:string;updated:string;pid?:number;exitCode?:number;error?:string;errorKind?:LaunchFailureKind;client:boolean;log:string }
export interface JavaRuntime {path:string;major:number;version:string}
export interface Entry { id: string; name: string; size: number; modified: string; directory: boolean; enabled: boolean; preview?: string; copies?:number; duplicateIds?:string[] }
export interface WorldBackup {id:string;worldId:string;name:string;created:string;files:number;bytes:number;reason?:'manual'|'scheduled'|'game-exit'}
export interface WorldBackupPolicy {worldId:string;intervalHours:0|1|6|12|24|168;onGameExit:boolean;keepAutomatic:number|null;nextDue?:string}
export interface WorldBackupRunStatus {worldId:string;state:'pending'|'running'|'complete'|'deferred'|'error';reason:'scheduled'|'game-exit';updated:string;message:string;lastBackup?:string}
export interface WorldBackupAutomationView {policies:WorldBackupPolicy[];status:WorldBackupRunStatus[]}
export interface ModVersionPlan {
  id:string;profileId:string;profileName:string;fromVersion:string;toVersion:string;loader:string;
  compatible:{projectId:string;title:string;fromFile:string;toFile:string;version:string;bytes:number;alreadyCurrent:boolean;wasDisabled?:boolean}[];
  unavailable:{file:string;title:string;reason:string}[];unrecognized:string[];totalBytes:number;expires:string;
}
export interface Preferences extends LauncherLifecyclePreferences { animations: boolean; reducedMotion: boolean; density: 'comfortable' | 'compact'; startPage: Section; linkedDirectory: string; useSharedDirectory: boolean; autoCheckMinecraftUpdates:boolean; theme: 'purple'; schema: 1; homePlayer:boolean;homeSkinId:string;homeScene:'dusk'|'aurora'|'obsidian'|'meadow'|'cherry'|'mountains'|'nether'|'end';homePose:'float'|'idle'|'walk'|'none';homeRotation:boolean;homeProfileId:string;gameWindowBehavior:import('./window-policy').GameWindowBehavior;focusLauncherAfterGame:boolean }
export interface Workspace { profiles: Profile[]; preferences: Preferences; revision: number; runtime: { version: string; home: string; legacyDetected: boolean } }
export interface Note { id: string; title: string; body: string; modified: string; profileId?: string }
export interface Skin { id: string; name: string; model: 'classic' | 'slim'; favorite: boolean; source: string; preview: string }
export interface AppliedSkinSnapshot {profileId:string;binding:string;revision:string;enabled:boolean;model:'classic'|'slim';target:'profile'|'singleplayer'|'servers'|'global';serverAddresses:string[];source:'local-override'|'none';skin?:Skin}
export interface OnlineSkin { id:string;name:string;model:'classic'|'slim';preview:string;wearers:number;views:number;firstSeen?:string }
export interface SavedServer { index:number; name:string; address:string; favorite:boolean }
export interface BedrockRoot {id:string;label:string;path:string;generation:'GDK'|'UWP'|'CUSTOM';source?:'detected'|'linked'}
export interface BedrockStatus {installed:boolean;version?:string;message:string;checked:string;roots:BedrockRoot[];previousTarget:'Windows'|'Android'|'Local';savedServers:number;legacySettingsPresent:boolean;queryFailed:boolean;warnings?:string[];installationState?:'installed'|'not-detected'|'unknown';installationChecked?:string;licenseState?:'unverified'}
export type BedrockHelpTopic='trial'|'offline';
export type BedrockKind='worlds'|'resourcepacks'|'behaviorpacks'|'skinpacks';
export interface BedrockEntry {id:string;name:string;folder:string;modified:string;sourceFolder?:string;description?:string;version?:string;readable?:boolean}
export interface BedrockSkin {id:string;name:string;packId:string;packName:string;texture:string;geometry:string;model:'classic'|'slim'|'custom';preview?:string;issue?:string}
export interface BedrockServer {id:string;name:string;address:string;port:number}
export interface BedrockServerList {revision:number;rows:BedrockServer[]}
export type BedrockServerMutation={revision:number}&({action:'add';name:string;address:string;port:number}|{action:'edit';id:string;name:string;address:string;port:number}|{action:'remove';id:string});
export interface ServerList { revision:string; rows:SavedServer[] }
export interface MinecraftVersion { id:string;type:'release'|'snapshot'|'old_beta'|'old_alpha';released:string }
export interface VersionCatalog { versions:MinecraftVersion[];latest:{release:string;snapshot:string};cached:boolean }
export interface VersionLoaderCheck {
  version:string;loader:string;javaMajor:number;
  loaderStatus:'available'|'requires-install'|'no-compatible-build'|'could-not-check';
  loaderVersion:string;loaderMessage:string;
  gameFilesReady:boolean;gameFilesMessage:string;
  clientStatus:'available'|'not-available'|'not-applicable'|'loader-too-old';clientMessage:string;
}
export interface OnlineSetup {
  microsoftClientId:string; clientIdSource:'missing'|'release'|'environment'|'local'; editable:boolean;
  serviceOrigin:string; skinNetworkOrigin:string; skinNetworkEditable:boolean; warnings:string[]; signIn:'not-configured'|'id-configured'; services:'not-configured'|'origin-configured';
}

export interface SkinNetworkDeploymentStatus {
  state: 'idle' | 'running' | 'complete' | 'error';
  step: string;
  message: string;
  updatedAt: number;
  origin?: string;
}
export interface ServerStatus { online:boolean; checked:string; players?:number; maxPlayers?:number; version?:string; motd?:string; latency?:number; favicon?:string; error?:string }
export type ServerMutation = {profileId:string;revision:string} & ({action:'add';name:string;address:string}|{action:'edit';index:number;name:string;address:string}|{action:'remove';index:number}|{action:'move';index:number;direction:'up'|'down'});
export interface Project { project_id: string; title: string; description: string; author: string; icon_url?: string; downloads: number; follows: number; versions: string[]; categories: string[]; project_type: string; slug: string }
export interface SearchResult { hits: Project[]; total_hits: number; offset: number; limit: number }
export type DiscoverSearchIndex='relevance'|'downloads'|'follows'|'newest'|'updated';
export interface ProjectDetails {
  id:string; slug:string; title:string; description:string; body:string; type:string; status:string; icon?:string;
  downloads:number; followers:number; license:string; versions:string[]; loaders:string[]; updated:string;
  gallery:{url:string;title:string}[];
}
export interface ProjectVersion {
  id:string; projectId:string; name:string; number:string; changelog:string; published:string; channel:string;
  gameVersions:string[]; loaders:string[]; files:{name:string;size:number;primary:boolean}[];
  dependencies:{projectId?:string;versionId?:string;type:string;fileName?:string}[];
}
export interface InstallPlan {
  id:string;projectId:string;versionId:string;profileId:string;profileName:string;title:string;expires:string;
  files:{projectId:string;versionId:string;title:string;name:string;size:number;folder:string;present:boolean}[];
  blockers:string[];warnings:string[];totalBytes:number;
}
export type DownloadState='queued'|'downloading'|'verifying'|'installing'|'successful'|'failed'|'canceled';
export interface DownloadJob {
  id:string;projectId:string;versionId:string;profileId:string;title:string;profileName:string;state:DownloadState;
  bytes:number;totalBytes:number;created:string;updated:string;error?:string;currentFile?:string;
}
export interface RequestMap {
  'profileGroups:list':{input:undefined;output:ProfileGroupCatalog};
  'profileGroups:create':{input:{name:string};output:ProfileGroupCatalog};
  'profileGroups:rename':{input:{id:string;name:string};output:ProfileGroupCatalog};
  'profileGroups:delete':{input:{id:string};output:ProfileGroupCatalog};
  'profileGroups:moveProfiles':{input:ProfileGroupMoveInput;output:ProfileGroupCatalog};
  'profileGroups:reorder':{input:ProfileGroupReorderInput;output:ProfileGroupCatalog};
  'modpacks:inspect':{input:{format:ModpackFormat};output:ModpackReview|undefined};
  'modpacks:inspectRemote':{input:{projectId:string;versionId:string};output:ModpackReview};
  'modpacks:release':{input:{ticket:string};output:void};
  'catalogDataPacks:plan':{input:{projectId:string;versionId:string;profileId:string;worldId:string};output:CatalogDataPackPlan};
  'catalogDataPacks:install':{input:{profileId:string;planId:string};output:CatalogDataPackResult};
  'catalogDataPacks:cancel':{input:{planId:string};output:void};
  'modpacks:import':{input:ModpackImportInput;output:{jobId:string}};
  'modpacks:status':{input:{jobId:string};output:ModpackJob};
  'modpacks:cancel':{input:{jobId:string};output:void};
  'modpacks:export':{input:{profileId:string;selectedPaths:string[]};output:{saved:boolean;files?:number}};
  'resourcePacks:order':{input:{profileId:string};output:ResourcePackOrderList};
  'resourcePacks:saveOrder':{input:{profileId:string;revision:string;selectedIds:string[]};output:ResourcePackOrderList};
  'bedrock:status': {input:undefined;output:BedrockStatus};
  'bedrock:launch': {input:undefined|{mode:'local'|'windows'};output:{runtime:'windows';mode:'local'|'windows';status:'requested';message:string}};
  'bedrock:help': {input:BedrockHelpTopic;output:void};
  'bedrock:store': {input:undefined;output:void};
  'bedrock:updates': {input:undefined;output:void};
  'bedrock:entries': {input:{rootId:string;kind:BedrockKind};output:BedrockEntry[]};
  'bedrock:icons': {input:{rootId:string;kind:BedrockKind;ids?:string[]};output:Record<string,string>};
  'bedrock:skins': {input:{rootId:string};output:BedrockSkin[]};
  'bedrock:linkFolder': {input:undefined;output:BedrockStatus|undefined};
  'bedrock:openRoot': {input:{rootId:string};output:void};
  'bedrock:open': {input:{rootId:string;kind:BedrockKind;id?:string};output:void};
  'bedrock:import': {input:undefined;output:boolean};
  'bedrock:servers': {input:undefined;output:BedrockServerList};
  'bedrock:serverChange': {input:BedrockServerMutation;output:BedrockServerList};
  'bedrock:serverOpen': {input:{id:string;revision:number;action:'join'|'add'};output:void};
  'launch:list': {input:undefined;output:GameSession[]};
  'launch:start': {input:{profileId:string;mode:'local';playerName:string;worldId?:string};output:GameSession};
  'launch:createAlternate': {input:{profileId:string;playerName:string;shareKeybinds:boolean};output:Profile};
  'launch:prepareExisting': {input:{profileId:string};output:Profile};
  'launch:worldSupport':{input:{profileId:string;worldId:string};output:WorldQuickPlaySupport};
  'launch:cancel': {input:{id:string};output:void};
  'launch:settings': {input:{profileId:string;settings:LaunchSettings;client:boolean};output:Profile};
  'launch:client': {input:{profileId:string;enabled:boolean};output:Profile};
  'launch:java': {input:undefined;output:JavaRuntime[]};
  'launch:chooseJava': {input:undefined;output:JavaRuntime|undefined};
  'launch:importClient': {input:{profileId:string};output:string|undefined};
  'launch:log': {input:{id:string};output:string};
  'launch:chooseHook':{input:undefined;output:string|undefined};
  'launch:gcSupport':{input:{profileId:string;javaPath:string};output:import('./java-controls').GarbageCollectorSupport};
  'launch:chooseWrapper':{input:undefined;output:string|undefined};
  'launchPresets:list':{input:undefined;output:RuntimePresetLibrary};
  'launchPresets:save':{input:{revision:number;name:string;settings:LaunchSettings};output:RuntimePresetLibrary};
  'launchPresets:rename':{input:{revision:number;id:string;name:string};output:RuntimePresetLibrary};
  'launchPresets:delete':{input:{revision:number;id:string};output:RuntimePresetLibrary};
  'launchPresets:setDefault':{input:{revision:number;id:string};output:RuntimePresetLibrary};
  'looks:list':{input:undefined;output:LookLibrary};
  'looks:save':{input:{name:string;skinId:string;cape:LookCape};output:LookLibrary};
  'looks:update':{input:{id:string;name?:string;favorite?:boolean};output:LookLibrary};
  'looks:delete':{input:{id:string};output:LookLibrary};
  'looks:history':{input:{profileId:string};output:LookHistory};
  'looks:apply':{input:{profileId:string;id:string};output:LookApplyResult};
  'looks:restore':{input:{profileId:string;historyId:string};output:LookApplyResult};
  'looks:deleteHistory':{input:{profileId:string;historyId:string};output:LookHistory};
  'media:open':{input:{profileId:string;id:string};output:MediaSource};
  'media:preview':{input:{ticket:string;edit:MediaEdit};output:MediaPreview};
  'media:export':{input:MediaExportInput;output:MediaExportResult};
  'media:close':{input:{ticket:string};output:void};
  'mediaProjects:list':{input:undefined;output:MediaProjectLibrary};
  'mediaProjects:saveImage':{input:ImageProjectInput;output:MediaProjectLibrary};
  'mediaProjects:saveVideo':{input:VideoProjectInput;output:MediaProjectLibrary};
  'mediaProjects:open':{input:{id:string};output:OpenMediaProject};
  'mediaProjects:rename':{input:{revision:string;id:string;name:string};output:MediaProjectLibrary};
  'mediaProjects:remove':{input:{revision:string;id:string};output:MediaProjectLibrary};
  'mediaProjects:relinkVideo':{input:{revision:string;id:string};output:MediaProjectLibrary};
  'video:tools':{input:undefined;output:VideoToolsStatus};
  'video:detectTools':{input:undefined;output:VideoToolsStatus};
  'video:chooseTools':{input:undefined;output:VideoToolsStatus};
  'video:pick':{input:undefined;output:VideoSource|undefined};
  'video:export':{input:{ticket:string;edit:VideoEdit};output:VideoExportStatus};
  'video:exportStatus':{input:undefined;output:VideoExportStatus};
  'video:cancel':{input:undefined;output:VideoExportStatus};
  'video:close':{input:{ticket:string};output:void};
  'storage:scan':{input:undefined;output:StorageReview};
  'storage:cleanup':{input:StorageCleanupInput;output:StorageCleanupResult};
  'music:list':{input:undefined;output:MusicLibrary};
  'music:import':{input:undefined;output:MusicImportResult};
  'music:addRadio':{input:{revision:string;name:string;url:string};output:MusicLibrary};
  'music:rename':{input:{revision:string;id:string;name:string};output:MusicLibrary};
  'music:remove':{input:{revision:string;id:string};output:MusicLibrary};
  'music:setQueue':{input:{revision:string;ids:string[]};output:MusicLibrary};
  'music:settings':{input:{revision:string;settings:Partial<MusicSettings>};output:MusicLibrary};
  'cosmetics:loadout': {input:{profileId:string};output:import('./cosmetics').CosmeticLoadout};
  'cosmetics:equip': {input:{profileId:string;loadout:import('./cosmetics').CosmeticLoadout};output:import('./cosmetics').CosmeticLoadout};
  'workspace:get': { input: undefined; output: Workspace };
  'profiles:create': { input: { name: string; version: string; loader: string; shared: boolean; playerName?:string; controls?:'shared'|'independent'; settings?:false|{profileId?:string}; inherit?:{profileId:string;kind:'controls'|'settings'} }; output: Profile };

  'catalog:versions': {input:undefined;output:VersionCatalog};
  'catalog:refresh': {input:undefined;output:VersionCatalog};
  'versions:checkSupport': {input:{version:string;loader:string};output:VersionLoaderCheck};
  'setup:get': {input:undefined;output:OnlineSetup};
  'setup:clientId': {input:{clientId:string};output:OnlineSetup};
  'setup:skinNetworkOrigin': {input:{origin:string};output:OnlineSetup};
  'setup:deploySkinNetwork': {input:undefined;output:void};
  'setup:skinNetworkProgress': {input:undefined;output:SkinNetworkDeploymentStatus};
  'setup:openHelp': {input:'registration'|'registrationHelp'|'publicClientHelp'|'javaGraphics';output:void};
  'profiles:favorite': { input: { id: string; favorite: boolean }; output: Profile };
  'profiles:rename': { input: { id: string; name: string }; output: Profile };
  'profiles:avatar': { input: { id: string; dataUrl: string }; output: Profile };
  'profiles:reorder': { input: { ids: string[] }; output: Profile[] };
  'profiles:remove': { input: { id: string }; output: { id: string; activeProfileId: string } };
  'profiles:inspectArchive': { input: undefined; output: ProfileArchiveReview|undefined };
  'profiles:importArchive': { input: { ticket:string;name:string }; output: Profile };
  'profiles:exportArchive': { input: { profileId:string;selectedPaths:string[] }; output: { saved:boolean;files?:number } };
  'content:list': { input: { profileId: string; kind: ContentKind }; output: Entry[] };
  'content:launchCheck': { input:{profileId:string};output:{hasAnyMods:boolean;hasActiveMods:boolean;hasActiveContent:boolean;vanillaMods:boolean} };
  'content:icons': { input: { profileId: string; kind: ContentKind }; output: Record<string,string> };
  'content:open': { input: { profileId: string; kind: ContentKind }; output: void };
  'content:toggle': { input: { profileId: string; id: string; enabled: boolean }; output: void };
  'content:disableAllMods': { input: { profileId:string }; output: { disabled:number } };
  'content:enableAllMods': { input: { profileId:string }; output: { enabled:number;skipped:number;conflicts:string[] } };
  'content:versionPlan': { input:{profileId:string;version:string};output:ModVersionPlan };
  'content:versionApply': { input:{planId:string;profileId:string;strategy:'update'|'disable-all'};output:{updated:number;disabled:number;unrecognized:string[]} };
  'content:updatePlan': { input:{profileId:string};output:InstalledUpdatePlan };
  'content:updateApply': { input:{profileId:string;planId:string;selectedIds:string[]};output:{updated:number;backupId:string} };
  'worlds:inspectExport':{input:{profileId:string;worldId:string};output:WorldExportReview};
  'worlds:export':{input:{ticket:string};output:WorldExportResult};
  'worlds:closeExport':{input:{ticket:string};output:void};
  'worlds:reviewRemoval':{input:{profileId:string;worldId:string};output:RecoveryReview};
  'worlds:remove':{input:{ticket:string};output:RecoveryResult};
  'worlds:recovery':{input:{profileId:string};output:RecoveryList};
  'worlds:restoreRemoved':{input:{profileId:string;id:string;revision:string};output:RecoveryResult};
  'worlds:closeRemoval':{input:{ticket:string};output:void};
  'worldDataPacks:reviewRemoval':{input:{profileId:string;worldId:string;revision:string;id:string};output:RecoveryReview};
  'worldDataPacks:remove':{input:{ticket:string};output:RecoveryResult};
  'worldDataPacks:recovery':{input:{profileId:string;worldId:string};output:RecoveryList};
  'worldDataPacks:restoreRemoved':{input:{profileId:string;worldId:string;id:string;revision:string};output:RecoveryResult};
  'worldDataPacks:closeRemoval':{input:{ticket:string};output:void};
  'worldDataPacks:list': {input:{profileId:string;worldId:string};output:WorldDataPackList};
  'worldDataPacks:setEnabled': {input:{profileId:string;worldId:string;revision:string;id:string;enabled:boolean};output:WorldDataPackList};
  'worldDataPacks:import': {input:{profileId:string;worldId:string;revision:string;mode:'zip'|'folder'};output:{imported:number;skipped:number;warnings:string[]}};
  'content:import': { input: { profileId: string; kind: ContentKind; mode?:'files'|'folders' }; output: { imported: number; skipped: number;warnings?:string[] } };
  'content:importDropped':{input:{profileId:string;kind:ContentKind;paths:string[]};output:{imported:number;skipped:number;warnings?:string[]}};
  'preferences:set': { input: Partial<Omit<Preferences, 'schema' | 'linkedDirectory' | 'theme'>>; output: Preferences };
  'preferences:chooseDirectory': { input: undefined; output: Preferences };
  'discover:search': { input: { query: string; kind: string; offset: number; version?: string; loader?: string; category?:'optimization'|'utility'; index?:DiscoverSearchIndex }; output: SearchResult };
  'discover:openSource': { input:{source:'curseforge';kind:string;query:string};output:void };
  'discover:project': {input:{projectId:string};output:ProjectDetails};
  'discover:versions': {input:{projectId:string};output:ProjectVersion[]};
  'discover:plan': {input:{projectId:string;versionId:string;profileId:string};output:InstallPlan};
  'downloads:list': {input:undefined;output:DownloadJob[]};
  'downloads:install': {input:{planId:string};output:DownloadJob};
  'downloads:cancel': {input:{id:string};output:void};
  'downloads:retry': {input:{id:string};output:InstallPlan};
  'downloads:clear': {input:undefined;output:void};
  'logs:read': { input: { profileId: string; filter: string }; output: string };
  'logs:export': {input:{profileId:string;text:string};output:{saved:boolean;name?:string}};
  'worldBackups:list': {input:{profileId:string;worldId?:string};output:WorldBackup[]};
  'worldBackups:create': {input:{profileId:string;worldId:string};output:WorldBackup};
  'worldBackups:automation': {input:{profileId:string};output:WorldBackupAutomationView};
  'worldBackups:configure': {input:{profileId:string;worldId:string;intervalHours:WorldBackupPolicy['intervalHours'];onGameExit:boolean;keepAutomatic:number|null};output:WorldBackupAutomationView};
  'worldBackups:delete': {input:{profileId:string;backupId:string};output:{deleted:1}};
  'worldBackups:restore': {input:{profileId:string;backupId:string};output:{imported:number;skipped:number;warnings:string[];names?:string[]}};
  'notes:list': { input: undefined; output: Note[] };
  'notes:save': { input: Note; output: Note };
  'notes:delete': { input: { id: string }; output: void };
  'skins:list': { input: undefined; output: Skin[] };
  'skins:applied': {input:{profileId:string};output:AppliedSkinSnapshot};
  'skins:exportPng': {input:{id:string};output:{saved:boolean;name?:string;model?:'classic'|'slim'}};
  'skins:exportBedrock': {input:{id:string;action:'save'|'import'};output:{saved:boolean;importRequested?:boolean;name?:string;model?:'classic'|'slim'}};
  'skins:openOfficial': {input:{target:'java'|'bedrock'};output:void};
  'skins:import': { input: undefined; output: { imported: number; skipped: number } };
  'skins:searchOnline': { input:{username:string};output:Skin };
  'skins:browseOnline': {input:{query?:string;offset?:number};output:OnlineSkin[]};
  'skins:saveOnline': {input:{id:string};output:Skin};
  'skins:update': { input: { id: string; name?: string; model?: 'classic' | 'slim'; favorite?: boolean }; output: Skin };
  'skins:delete': { input: { id: string }; output: void };
  'skins:apply': { input: { profileId: string; skinId: string | null; target?:'profile'|'singleplayer'|'servers'|'global';serverAddresses?:string[] }; output: { profileId: string; profileName: string; enabled: boolean; model: 'classic' | 'slim'; clientEnabled: boolean; updatedProfiles?:number;skippedProfiles?:number;appliedLive?:boolean;skinNetworkStatus?:'published'|'removed'|'not-configured'|'failed';skinNetworkMessage?:string } };
  'skins:share': { input: { profileId:string; skinId:string|null }; output: { skinNetworkStatus:'published'|'removed'|'not-configured'|'failed'; skinNetworkMessage:string } };
  'servers:list': { input:{profileId:string};output:ServerList };
  'servers:change': { input:ServerMutation;output:ServerList };
  'servers:favorite': { input:{profileId:string;index:number;revision:string;favorite:boolean};output:ServerList };
  'servers:status': { input:{profileId:string;index:number;revision:string;forceRefresh?:boolean};output:ServerStatus };
  'window:control': { input: 'minimize' | 'maximize' | 'close'; output: void };
  'window:lifecycleStatus':{input:void;output:LauncherLifecycleStatus};
  'window:setLoginStartup':{input:{mode:LoginStartupMode};output:LoginStartupStatus};
  'notifications:list':{input:void;output:NotificationFeed};
  'notifications:test':{input:void;output:{desktopRequested:boolean;message:string}};
}
export type Channel = keyof RequestMap;
export type Result<T> = { ok: true; value: T } | { ok: false; error: { code: string; message: string } };
export interface Bridge {
  importDroppedFiles(profileId:string,kind:ContentKind,files:File[]):Promise<Result<RequestMap['content:importDropped']['output']>>;
  request<K extends Channel>(channel: K, input: RequestMap[K]['input']): Promise<Result<RequestMap[K]['output']>>;
  onWorkspaceChanged(listener: () => void): () => void;
  onLaunchChanged(listener: () => void): () => void;
  onNotificationsChanged?(listener:()=>void):()=>void;
  onNotificationOpen?(listener:(profileId?:string)=>void):()=>void;
}
declare global { interface Window { raichi?: Bridge } }
