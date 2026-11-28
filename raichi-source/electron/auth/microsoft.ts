import type {MinecraftAccount} from '../../src/shared/accounts';

export type AuthFetcher=(url:string,init?:RequestInit)=>Promise<Response>;
export type MicrosoftTokens={accessToken:string;refreshToken:string;expiresAt:number};
export type MinecraftSession={account:MinecraftAccount;accessToken:string;xuid:string;clientId:string};
export type DeviceGrant={deviceCode:string;userCode:string;verificationUri:string;expiresAt:number;intervalSeconds:number};
export class AccountError extends Error {constructor(readonly code:string,message:string){super(message);this.name='AccountError';}}
const OAUTH='https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPE='XboxLive.signin offline_access';
const token=(value:unknown)=>typeof value==='string'&&value.length>0&&value.length<=65536&&!/[\x00-\x20\x7f]/.test(value);
const seconds=(value:unknown,min=1,max=172800)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
export function publicClientId(value:unknown):string {if(typeof value!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value))throw new AccountError('NOT_CONFIGURED','Raichi’s Microsoft application ID must be configured before sign-in.');return value.toLowerCase();}
function oauthFailure(code:unknown):AccountError {
  if(code==='invalid_grant'||code==='interaction_required')return new AccountError('REAUTH_REQUIRED','Microsoft requires a new sign-in. Your game files are unchanged.');
  if(code==='authorization_declined'||code==='access_denied')return new AccountError('CONSENT_DENIED','Microsoft sign-in was declined.');
  if(code==='expired_token'||code==='bad_verification_code')return new AccountError('EXPIRED','This sign-in code expired. Start sign-in again.');
  if(code==='invalid_client'||code==='unauthorized_client'||code==='invalid_scope')return new AccountError('APPLICATION_SETUP','Microsoft did not accept Raichi’s application registration. Check its public-client settings and permitted Xbox/Minecraft access.');
  return new AccountError('AUTH_SERVICE','Microsoft could not complete sign-in. Try again later.');
}
export function officialSkinUrl(value:unknown):string|undefined {if(typeof value!=='string')return;try{const url=new URL(value);if(!['https:','http:'].includes(url.protocol)||url.hostname!=='textures.minecraft.net'||url.port||url.username||url.password||url.search||url.hash||!/^\/texture\/[a-f0-9]{32,128}$/i.test(url.pathname))return;url.protocol='https:';return url.href;}catch{return;}}

/** Fixed official endpoints. Neither tokens nor untrusted response bodies enter errors/logs. */
export class MicrosoftIdentity {
  constructor(private readonly fetcher:AuthFetcher,private readonly now:()=>number=Date.now){}
  private async json(url:string,init:RequestInit={},signal?:AbortSignal):Promise<{status:number;body:any}>{
    const timeout=AbortSignal.timeout(20000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
    let response:Response;
    try{response=await this.fetcher(url,{...init,redirect:'error',signal:combined,headers:{Accept:'application/json',...init.headers}});}catch{if(signal?.aborted)throw new AccountError('CANCELED','Sign-in was canceled.');throw new AccountError('NETWORK','The Microsoft, Xbox or Minecraft service could not be reached. Check your connection and retry.');}
    if(response.status>=300&&response.status<400)throw new AccountError('AUTH_SERVICE','An authentication service returned an unexpected redirect.');
    const reader=response.body?.getReader();let length=0;const parts:Uint8Array[]=[];
    if(reader)try{for(;;){const item=await reader.read();if(item.done)break;length+=item.value.length;if(length>262144){await reader.cancel();throw new AccountError('AUTH_SERVICE','An authentication response exceeded its size limit.');}parts.push(item.value);}}catch(error){if(error instanceof AccountError)throw error;throw new AccountError('NETWORK','The authentication response was interrupted. Retry sign-in.');}
    let body:any;try{body=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new AccountError('AUTH_SERVICE','An authentication service returned an unreadable response.');}
    return {status:response.status,body};
  }
  private form(url:string,data:Record<string,string>,signal?:AbortSignal){return this.json(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data).toString()},signal);}
  private post(url:string,body:unknown,signal?:AbortSignal){return this.json(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},signal);}
  async begin(client:string,signal?:AbortSignal):Promise<DeviceGrant>{
    const {status,body}=await this.form(OAUTH+'/devicecode',{client_id:publicClientId(client),scope:SCOPE},signal);
    if(status!==200)throw oauthFailure(body?.error);
    let uri:URL;try{uri=new URL(body.verification_uri);}catch{throw new AccountError('AUTH_SERVICE','Microsoft returned an invalid verification page.');}
    if(uri.protocol!=='https:'||!['microsoft.com','www.microsoft.com','login.microsoftonline.com','login.live.com'].includes(uri.hostname)||uri.username||uri.password||uri.port||uri.search||uri.hash||!['/link','/devicelogin','/common/oauth2/deviceauth','/oauth20_remoteconnect.srf'].includes(uri.pathname)||!token(body.device_code)||typeof body.user_code!=='string'||!/^[A-Z0-9-]{4,32}$/i.test(body.user_code)||!seconds(body.expires_in,30,1800)||!seconds(body.interval??5,1,60))throw new AccountError('AUTH_SERVICE','Microsoft returned an invalid sign-in challenge.');
    return {deviceCode:body.device_code,userCode:body.user_code,verificationUri:uri.href,expiresAt:this.now()+body.expires_in*1000,intervalSeconds:body.interval??5};
  }
  private tokens(body:any,previousRefresh?:string):MicrosoftTokens {
    const refresh=body?.refresh_token??previousRefresh;
    if(!token(body?.access_token)||!token(refresh)||!seconds(body?.expires_in,1,172800)||body.token_type?.toLowerCase()!=='bearer')throw new AccountError('AUTH_SERVICE','Microsoft returned incomplete session credentials. Start sign-in again.');
    return {accessToken:body.access_token,refreshToken:refresh,expiresAt:this.now()+body.expires_in*1000};
  }
  async poll(client:string,deviceCode:string,signal?:AbortSignal):Promise<{state:'pending'|'slow-down'}|{state:'complete';tokens:MicrosoftTokens}>{
    const {status,body}=await this.form(OAUTH+'/token',{client_id:publicClientId(client),grant_type:'urn:ietf:params:oauth:grant-type:device_code',device_code:deviceCode},signal);
    if(status===200)return {state:'complete',tokens:this.tokens(body)};
    if(body?.error==='authorization_pending')return {state:'pending'};
    if(body?.error==='slow_down')return {state:'slow-down'};
    throw oauthFailure(body?.error);
  }
  async refresh(client:string,refreshToken:string,signal?:AbortSignal):Promise<MicrosoftTokens>{
    const {status,body}=await this.form(OAUTH+'/token',{client_id:publicClientId(client),grant_type:'refresh_token',refresh_token:refreshToken,scope:SCOPE},signal);
    if(status!==200)throw oauthFailure(body?.error);return this.tokens(body,refreshToken);
  }
  async minecraft(tokens:MicrosoftTokens,client:string,signal?:AbortSignal):Promise<MinecraftSession>{
    const user=await this.post('https://user.auth.xboxlive.com/user/authenticate',{Properties:{AuthMethod:'RPS',SiteName:'user.auth.xboxlive.com',RpsTicket:'d='+tokens.accessToken},RelyingParty:'http://auth.xboxlive.com',TokenType:'JWT'},signal);
    if(user.status!==200||!token(user.body?.Token))throw new AccountError('XBOX_SIGN_IN','Xbox sign-in did not succeed. Check this account on the Xbox website, then retry.');
    const xsts=await this.post('https://xsts.auth.xboxlive.com/xsts/authorize',{Properties:{SandboxId:'RETAIL',UserTokens:[user.body.Token]},RelyingParty:'rp://api.minecraftservices.com/',TokenType:'JWT'},signal);
    if(xsts.status!==200){const code=xsts.body?.XErr;if(code===2148916233)throw new AccountError('XBOX_PROFILE_REQUIRED','Create this account’s Xbox profile on xbox.com, then sign in again.');if([2148916235,2148916236,2148916237,2148916238].includes(code))throw new AccountError('XBOX_FAMILY_RESTRICTIONS','Xbox requires account or family setup before this account can play. Complete it on Microsoft’s website.');throw new AccountError('XBOX_SIGN_IN','Xbox did not authorize Minecraft access for this account.');}
    const claims=xsts.body?.DisplayClaims?.xui?.[0],uhs=claims?.uhs,xuid=claims?.xid??'';
    if(!token(xsts.body?.Token)||typeof uhs!=='string'||!/^\d{1,40}$/.test(uhs)||typeof xuid!=='string'||!/^\d{0,40}$/.test(xuid))throw new AccountError('AUTH_SERVICE','Xbox returned an invalid account identity.');
    const minecraft=await this.post('https://api.minecraftservices.com/authentication/login_with_xbox',{identityToken:`XBL3.0 x=${uhs};${xsts.body.Token}`},signal);
    if(minecraft.status!==200||!token(minecraft.body?.access_token)||!seconds(minecraft.body?.expires_in,60,172800))throw new AccountError(minecraft.status===403?'APPLICATION_SETUP':'MINECRAFT_SIGN_IN',minecraft.status===403?'Minecraft did not authorize Raichi’s application. The Raichi-owned registration needs Minecraft access before online play can be verified.':'Minecraft sign-in did not succeed. Retry later.');
    const accessToken=minecraft.body.access_token,headers={Authorization:'Bearer '+accessToken};
    const owned=await this.json('https://api.minecraftservices.com/entitlements/mcstore',{headers},signal);
    if(owned.status!==200||!Array.isArray(owned.body?.items))throw new AccountError('OWNERSHIP_CHECK','Minecraft ownership could not be checked. No online game was started.');
    if(!owned.body.items.some((item:any)=>item?.name==='game_minecraft'||item?.name==='product_minecraft'))throw new AccountError('MINECRAFT_NOT_OWNED','This Microsoft account does not report ownership of Minecraft: Java Edition. Choose the account that owns the game.');
    const profile=await this.json('https://api.minecraftservices.com/minecraft/profile',{headers},signal);
    if(profile.status===404)throw new AccountError('MINECRAFT_PROFILE_REQUIRED','Create this account’s Java player profile on minecraft.net, then sign in again.');
    if(profile.status!==200||typeof profile.body?.id!=='string'||!/^[a-f0-9]{32}$/i.test(profile.body.id)||typeof profile.body?.name!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(profile.body.name))throw new AccountError('MINECRAFT_PROFILE','Minecraft did not return a valid owned player profile.');
    const skin=Array.isArray(profile.body.skins)?profile.body.skins.find((row:any)=>row?.state==='ACTIVE'):undefined;
    const uuid=profile.body.id.toLowerCase();return {account:{id:uuid,uuid,username:profile.body.name,skinUrl:officialSkinUrl(skin?.url),model:skin?.variant==='SLIM'?'slim':'classic',lastVerified:new Date(this.now()).toISOString(),expiresAt:new Date(this.now()+minecraft.body.expires_in*1000).toISOString(),state:'ready'},accessToken,xuid,clientId:publicClientId(client)};
  }
}
