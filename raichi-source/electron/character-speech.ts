import {spawn} from 'node:child_process';import path from 'node:path';import {greetingText} from '../src/shared/player-life';
export interface CharacterVoice {available:boolean;audio?:string;message?:string}
const script=String.raw`$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Speech;$taskBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());$taskText=[Text.Encoding]::UTF8.GetString($taskBytes);if($taskText.Length -gt 400){throw 'Greeting too long'};$taskStream=[IO.MemoryStream]::new();$taskSpeech=[System.Speech.Synthesis.SpeechSynthesizer]::new();try{$taskSpeech.Rate=-1;$taskSpeech.SetOutputToWaveStream($taskStream);$taskSpeech.Speak($taskText);$taskSpeech.SetOutputToNull();[Console]::Out.Write([Convert]::ToBase64String($taskStream.ToArray()))}finally{$taskSpeech.Dispose();$taskStream.Dispose()}`;
export async function renderLocalGreeting(text:string):Promise<Buffer>{
  if(process.platform!=='win32')throw Error('No local Windows voice is available.');
  return new Promise((resolve,reject)=>{
    const executable=path.join(process.env.WINDIR??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const child=spawn(executable,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});let output='',error='',settled=false;
    const finish=(cause?:Error,value?:Buffer)=>{if(settled)return;settled=true;clearTimeout(timer);cause?reject(cause):resolve(value!);};
    const timer=setTimeout(()=>{child.kill();finish(Error('Local voice took too long.'));},15000);
    child.stdout.on('data',chunk=>{output+=chunk.toString('ascii');if(output.length>2800000){child.kill();finish(Error('Local greeting audio is too large.'));}});child.stderr.on('data',chunk=>error=(error+chunk.toString()).slice(-1000));child.on('error',cause=>finish(cause));child.stdin.on('error',()=>{});child.once('close',code=>{if(settled)return;if(code!==0||error){finish(Error('The installed local voice could not speak.'));return;}try{if(!/^[A-Za-z0-9+/=\s]+$/.test(output))throw Error('Invalid local audio');const bytes=Buffer.from(output.trim(),'base64');if(bytes.length<44||bytes.length>2000000||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw Error('Invalid local greeting audio');finish(undefined,bytes);}catch(cause){finish(cause instanceof Error?cause:Error('Invalid greeting audio'));}});
    child.stdin.end(Buffer.from(text,'utf8').toString('base64'));
  });
}
/** Preset greetings and validated local companion replies. No microphone or remote voice service. */
export class CharacterSpeech {
  private active=false;private last=-Infinity;private cache=new Map<string,string>();
  constructor(private render=renderLocalGreeting,private now=Date.now){}
  async greeting(input:{index:number;personal?:boolean},playerName:string,enabled:boolean):Promise<CharacterVoice>{
    if(!enabled)throw Error('Enable local character voice first.');if(!input||Object.keys(input).some(key=>!['index','personal'].includes(key))||!Number.isInteger(input.index)||input.index<0||input.index>4||input.personal!==undefined&&typeof input.personal!=='boolean')throw Error('Choose a character greeting.');
    const name=/^[A-Za-z0-9_]{3,16}$/.test(playerName)?playerName:'';return this.say(greetingText(input.index+1,input.personal?name:''),enabled);
  }
  async say(text:string,enabled:boolean):Promise<CharacterVoice>{
    if(!enabled)throw Error('Enable local character voice first.');if(typeof text!=='string'||!text.trim()||text.length>400||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('The companion reply is too long to speak.');
    if(this.active||this.now()-this.last<3500)return{available:false,message:'The character is finishing a greeting.'};this.last=this.now();this.active=true;
    try{let audio=this.cache.get(text);if(!audio){const bytes=await this.render(text);audio='data:audio/wav;base64,'+bytes.toString('base64');this.cache.set(text,audio);if(this.cache.size>16)this.cache.delete(this.cache.keys().next().value!);}return{available:true,audio};}catch{return{available:false,message:'Local voice unavailable. Text greetings are still on.'};}finally{this.active=false;}
  }
}
