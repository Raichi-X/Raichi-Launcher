/** Local diagnostic tools. No upload or network operation is performed here. */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'other';
export type LogFilter = LogLevel | 'all';
export interface LogLine { number:number; text:string; level:LogLevel }
export const MAX_DIAGNOSTIC_CHARS = 2 * 1024 * 1024;
export const MAX_VISIBLE_LINES = 4000;

/** Deliberately errs toward hiding too much when a log contains a secret or path. */
export function redactLog(value:string):string {
  return value.slice(-MAX_DIAGNOSTIC_CHARS)
    .replace(/\bBearer\s+(?!\[hidden\])[^\s"'<>]+/gi, 'Bearer [hidden]')
    .replace(/((?:--)?(?:access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?token|session[_-]?(?:id|token)|password|passwd|authorization|api[_-]?key|client[_-]?secret|secret)\b["']?[^\S\r\n]*(?:(?:[:=])[^\S\r\n]*|[^\S\r\n]+))(?:Bearer\s+)?(?:\[hidden(?: [^\]\r\n]+)?\]|"[^"\r\n]*"|'[^'\r\n]*'|[^\s,:="'\]}]+)/gi, '$1[hidden]')
    .replace(/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[hidden token]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[hidden id]')
    .replace(/\b[0-9a-f]{32}\b/gi, '[hidden id]')
    .replace(/(?:https?|wss?|file):\/\/[^\s<>"']+/gi, '[hidden address]')
    .replace(/\b[A-Za-z]:[\\/][^\r\n"<>|]*/g, '[hidden path]')
    .replace(/\\\\[^\s\\]+\\[^\r\n"<>|]*/g, '[hidden path]')
    .replace(/(?:\/|\\)(?:Users|home|tmp|var|private|AppData)(?:\/|\\)[^\r\n"<>|]*/gi, '[hidden path]')
    .replace(/\[(?=[^\]\r\n]*(?:::|(?:[0-9a-f]{1,4}:){7}))[0-9a-f:.]+\](?::\d{1,5})?/gi, '[hidden address]')
    .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])/gi, '[hidden address]')
    .replace(/(?<![\w:])[0-9a-f]{0,4}(?::[0-9a-f]{1,4})*::[0-9a-f:]*(?![\w:])/gi, '[hidden address]')
    .replace(/(^|[\s(=,])::(?:1)?(?=$|[\s),])/g, '$1[hidden address]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, '[hidden address]')
    .replace(/\b(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]{1,62}:\d{1,5}\b/gi, match=>/\.(?:java|kt|js|ts|tsx|class):\d+$/i.test(match)?match:'[hidden address]')
    .replace(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|gg|io|dev|xyz|fun|co|uk|de|eu|us|me|online|games|game|club|site|cloud|app|ru|in|jp|fr|ca|au|cz|nl|pl|info|biz|mc)(?::\d{1,5})?\b/gi, '[hidden address]')
    .replace(/((?:connecting to|connected to|server address|server ip|hostname|remote address)\s*[:=]?\s+)(?!\[hidden)[^\s,;]+(?:,\s*\d{1,5})?/gi, '$1[hidden address]');
}

export function parseLog(value:string):LogLine[] {
  if (!value) return [];
  const rows=value.replace(/\r\n?/g,'\n').split('\n');
  if(rows.at(-1)==='') rows.pop();
  let previous:LogLevel='other';
  return rows.map((text,index)=>{
    const tag=text.match(/(?:\[[^\]\n]*\/|\[|^\s*)(ERROR|FATAL|SEVERE|WARN(?:ING)?|INFO|DEBUG|TRACE)(?:\]|\s|:)/i)?.[1]?.toUpperCase();
    let level:LogLevel=tag==='ERROR'||tag==='FATAL'||tag==='SEVERE'?'error':tag?.startsWith('WARN')?'warn':tag==='INFO'?'info':tag==='DEBUG'||tag==='TRACE'?'debug':'other';
    if(level==='other' && /^(?:\s+at\s|\s*Caused by:|\s*Suppressed:|\s*\.\.\. \d+ more)/.test(text)) level=previous;
    previous=level;
    return {number:index+1,text,level};
  });
}

export function selectLogLines(lines:LogLine[],query:string,level:LogFilter,limit=MAX_VISIBLE_LINES) {
  const needle=query.trim().toLocaleLowerCase();
  const matches=lines.filter(line=>(level==='all'||line.level===level)&&(!needle||line.text.toLocaleLowerCase().includes(needle)));
  const count=Math.max(0,limit);
  return {rows:count?matches.slice(-count):[],matched:matches.length,omitted:Math.max(0,matches.length-count)};
}

export interface LogPollerOptions {
  read:(profileId:string)=>Promise<string>;
  onValue:(value:string,profileId:string)=>void;
  onError:(message:string)=>void;
  onBusy:(busy:boolean)=>void;
  intervalMs?:number;
  schedule?:(callback:()=>void,delay:number)=>unknown;
  unschedule?:(handle:unknown)=>void;
}

/** Serializes reads across profile changes; old results can never replace the new profile. */
export function createLogPoller(options:LogPollerOptions) {
  const schedule=options.schedule??((callback,delay)=>setTimeout(callback,delay));
  const unschedule=options.unschedule??(handle=>clearTimeout(handle as ReturnType<typeof setTimeout>));
  let profileId='',live=false,active=false,disposed=false,generation=0,inFlight=false,pending=false,timer:unknown;
  function clearTimer(){if(timer!==undefined){unschedule(timer);timer=undefined;}}
  async function pump(){
    if(disposed||inFlight||!pending||!active||!profileId)return;
    pending=false;inFlight=true;options.onBusy(true);
    const requestedProfile=profileId,requestedGeneration=generation;
    try{
      const value=await options.read(requestedProfile);
      if(!disposed&&active&&generation===requestedGeneration)options.onValue(value,requestedProfile);
    }catch(error){
      if(!disposed&&active&&generation===requestedGeneration)options.onError(error instanceof Error?error.message:'The log could not be read.');
    }finally{
      inFlight=false;
      if(!disposed){
        options.onBusy(false);
        if(pending)void pump();
        else if(active&&live&&profileId){clearTimer();timer=schedule(()=>{timer=undefined;pending=true;void pump();},options.intervalMs??2000);}
      }
    }
  }
  return {
    configure(next:{profileId?:string;live:boolean;active:boolean}){
      clearTimer();generation++;profileId=next.profileId??'';live=next.live;active=next.active;
      pending=active&&!!profileId;
      if(!pending&&!disposed)options.onBusy(false);
      void pump();
    },
    refresh(){if(!disposed&&active&&profileId){clearTimer();pending=true;void pump();}},
    dispose(){disposed=true;generation++;pending=false;clearTimer();}
  };
}
