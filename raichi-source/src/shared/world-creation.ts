export interface WorldCreationDraft {name:string;seed:string;mode:'survival'|'creative';difficulty:'peaceful'|'easy'|'normal'|'hard';terrain:'normal'|'flat';hardcore:boolean;commands:boolean;structures:boolean;bonusChest:boolean}
export interface WorldCreationPayload extends WorldCreationDraft {id:string;folder:string}
export interface WorldCreationSupport {supported:boolean;message:string}
export const defaultWorldCreation:WorldCreationDraft={name:'New world',seed:'',mode:'survival',difficulty:'normal',terrain:'normal',hardcore:false,commands:false,structures:true,bonusChest:false};
export function validateWorldCreation(value:unknown):WorldCreationDraft {
 const input=value as WorldCreationDraft;if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==Object.keys(defaultWorldCreation).length||Object.keys(input).some(key=>!Object.hasOwn(defaultWorldCreation,key)))throw Error('Choose supported new-world settings.');
 const brokenUnicode=/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
 if(typeof input.name!=='string'||!input.name.trim()||input.name.length>80||/[\x00-\x1f\x7f]/.test(input.name)||brokenUnicode.test(input.name))throw Error('Use a world name of 1–80 characters.');if(typeof input.seed!=='string'||input.seed.length>64||/[\x00-\x1f\x7f]/.test(input.seed)||brokenUnicode.test(input.seed))throw Error('Use a seed of up to 64 characters, or leave it blank for a random world.');
 if(!['survival','creative'].includes(input.mode)||!['peaceful','easy','normal','hard'].includes(input.difficulty)||!['normal','flat'].includes(input.terrain)||['hardcore','commands','structures','bonusChest'].some(key=>typeof(input as any)[key]!=='boolean'))throw Error('Choose valid new-world options.');if(input.hardcore&&(input.mode!=='survival'||input.difficulty!=='hard'||input.commands||input.bonusChest))throw Error('Hardcore uses Survival, Hard difficulty, no commands and no bonus chest.');
 return{...input,name:input.name.trim().normalize('NFC'),seed:input.seed.trim()};
}
