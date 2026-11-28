import {BrowserWindow,desktopCapturer,net,screen,session} from 'electron';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import type {GameSession} from '../src/shared/contracts';
import {chooseMinecraftCapture,minecraftWindowBounds,minecraftWindowIds,projectorBounds} from './game-projector-source';

const projectorUrl='raichi://app/raichi-projector.html';
const projectorOrigin='raichi://app';
const projectorAssets=new Set([
  '/raichi-projector.html','/raichi-projector.css','/raichi-projector.js',
  '/fonts/DM-Sans-Regular.ttf','/fonts/DM-Sans-SemiBold.ttf',
]);

export class GameProjector {
  private window?:BrowserWindow;
  private game?:{sessionId:string;pid:number;profileId:string};
  private media?:Electron.Session;

  constructor(private readonly sessions:()=>GameSession[],private readonly appRoot:string){}

  private get pageUrl(){return this.game?`${projectorUrl}#${encodeURIComponent(this.game.profileId)}`:projectorUrl;}

  private getMediaSession(){
    if(this.media)return this.media;
    const media=session.fromPartition('persist:raichi-game-projector',{cache:false});
    media.protocol.handle('raichi',async request=>{
      const url=new URL(request.url);
      if(url.host!=='app'||url.search||!projectorAssets.has(url.pathname))return new Response('Not found',{status:404});
      const asset=await net.fetch(pathToFileURL(path.join(this.appRoot,url.pathname.slice(1))).href);
      if(url.pathname!=='/raichi-projector.html')return asset;
      const headers=new Headers(asset.headers);
      headers.set('Permissions-Policy','camera=(), microphone=(), display-capture=(self), fullscreen=(self)');
      return new Response(asset.body,{status:asset.status,headers});
    });
    const isProjector=(contents:Electron.WebContents|null,details:{isMainFrame:boolean;requestingUrl?:string})=>
      details.isMainFrame&&
      (details.requestingUrl===undefined||details.requestingUrl===projectorUrl||details.requestingUrl===this.pageUrl)&&
      Boolean(this.game&&this.isRunning(this.game)&&this.window&&!this.window.isDestroyed()&&
        contents===this.window.webContents&&contents?.getURL()===this.pageUrl);
    media.setPermissionRequestHandler((contents,permission,callback,details)=>{
      // Some Electron builds report display capture as "media" with no camera or microphone types.
      const legacyDisplayCapture=permission==='media'&&'mediaTypes' in details&&
        Array.isArray(details.mediaTypes)&&details.mediaTypes.length===0;
      callback(isProjector(contents,details)&&(permission==='display-capture'||permission==='fullscreen'||legacyDisplayCapture));
    });
    media.setPermissionCheckHandler((contents,permission,origin,details)=>
      (permission==='display-capture'||permission==='fullscreen')&&
      origin.replace(/\/$/,'')===projectorOrigin&&isProjector(contents,details));
    this.media=media;
    return media;
  }

  async open(profileId:string){
    if(process.platform!=='win32')throw Error('Game Projector is available on Windows.');
    const running=this.sessions().find(row=>row.profileId===profileId&&row.state==='running'&&row.pid);
    if(!running?.pid)throw Error('Start Minecraft for this profile before opening Game Projector.');
    if(this.window&&!this.window.isDestroyed()&&this.game?.sessionId===running.id){
      if(this.window.isMinimized())this.window.restore();
      this.window.focus();
      return;
    }
    this.close();
    const displays=screen.getAllDisplays();
    const current=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const initialBounds=projectorBounds(displays,current.id);
    const media=this.getMediaSession();
    const window=new BrowserWindow({
      ...initialBounds,minWidth:420,minHeight:285,
      show:false,title:'Raichi Game Projector',backgroundColor:'#12111a',
      webPreferences:{session:media,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false},
    });
    const game={sessionId:running.id,pid:running.pid,profileId};
    this.window=window;
    this.game=game;
    const pageUrl=this.pageUrl;
    const isCurrent=()=>this.window===window&&this.game===game&&!window.isDestroyed()&&this.isRunning(game);
    media.setDisplayMediaRequestHandler((request,callback)=>{
      const frame=window.isDestroyed()?undefined:window.webContents.mainFrame;
      if(!isCurrent()||!request.userGesture||!request.videoRequested||request.audioRequested||!frame||request.frame!==frame||frame.url!==pageUrl){
        callback(null);
        return;
      }
      void this.captureSource(game.pid).then(source=>callback(source&&isCurrent()?{video:source}:null),()=>callback(null));
    });
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    window.webContents.on('will-navigate',event=>event.preventDefault());
    window.on('closed',()=>{
      if(this.window===window){this.window=undefined;this.game=undefined;media.setDisplayMediaRequestHandler(null);}
    });
    try{
      const [gameBounds]=await Promise.all([
        displays.length>1?minecraftWindowBounds(game.pid).catch(()=>undefined):undefined,
        window.loadURL(pageUrl),
      ]);
      if(isCurrent()){
        if(gameBounds){
          const gameDisplay=screen.getDisplayMatching(screen.screenToDipRect(null,gameBounds));
          const placement=projectorBounds(screen.getAllDisplays(),gameDisplay.id);
          if(placement)window.setBounds(placement);
        }
        window.show();
      }
      else if(!window.isDestroyed())window.close();
    }catch(error){
      if(!window.isDestroyed())window.close();
      throw error;
    }
  }

  private isRunning(game:{sessionId:string;pid:number}){
    return this.sessions().some(row=>row.id===game.sessionId&&row.state==='running'&&row.pid===game.pid);
  }

  private async captureSource(pid:number){
    const handles=await minecraftWindowIds(pid);
    if(!handles.length)return;
    const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
    const source=chooseMinecraftCapture(sources,handles);
    if(!source)return;
    const currentHandles=await minecraftWindowIds(pid);
    return chooseMinecraftCapture([source],currentHandles);
  }

  gameChanged(){
    if(this.game&&!this.isRunning(this.game))this.close();
  }

  close(){
    const window=this.window;
    this.window=undefined;
    this.game=undefined;
    this.media?.setDisplayMediaRequestHandler(null);
    if(window&&!window.isDestroyed())window.destroy();
  }
}
