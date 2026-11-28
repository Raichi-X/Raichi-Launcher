export const companionActions=['rest','look','wave','walk','run','fly','sit','crouch','stretch','dance','jump','spin','hide','show','tiny','grow','follow','roam','park'] as const;
export type CompanionAction=typeof companionActions[number];
export interface CompanionGesture {type:CompanionAction;durationMs:number}
export interface CompanionSettings {enabled:boolean;size:'tiny'|'small'|'medium';muted:boolean;reducedMotion:boolean;behavior:'roam'|'follow'|'park';name:string;personality:'friendly'|'playful'|'calm';remember:boolean;quality:'balanced'|'compact';ambientGreetings:boolean}
export const defaultCompanionSettings:CompanionSettings={enabled:false,size:'small',muted:true,reducedMotion:false,behavior:'roam',name:'Raichi',personality:'friendly',remember:false,quality:'balanced',ambientGreetings:false};
export interface CompanionTurn {id:string;role:'user'|'assistant';text:string;created:string;action?:CompanionGesture}
export interface CompanionStatus {runtimeState:'needs-engine'|'not-ready'|'starting'|'downloading'|'ready'|'thinking'|'paused'|'error';download?:{received:number;total:number;phase:string};error?:string;turns:CompanionTurn[];settings:CompanionSettings;modelName:string;ready:boolean;storageLabel:string;engineFound:boolean;bundled?:boolean}
export interface CompanionChatInput {text:string}
export interface CompanionSettingsInput {enabled?:boolean;size?:CompanionSettings['size'];muted?:boolean;reducedMotion?:boolean;behavior?:CompanionSettings['behavior'];name?:string;personality?:CompanionSettings['personality'];remember?:boolean;quality?:CompanionSettings['quality'];ambientGreetings?:boolean}
