import type {Argument,GameMetadata,Rule} from './metadata';
export type QuickPlayRuleEvaluator=(rules:Rule[]|undefined,features:Record<string,boolean>)=>boolean;
export interface QuickPlayCapability {supported:boolean;message:string}
export interface QuickPlayExpansion {features:Record<string,boolean>;values:Record<string,string>}
const disabledFeatures={has_quick_plays_support:false,is_quick_play_singleplayer:false,is_quick_play_multiplayer:false,is_quick_play_realms:false};
const singleplayerFeatures={...disabledFeatures,is_quick_play_singleplayer:true};
type Metadata=Pick<GameMetadata,'arguments'|'minecraftArguments'>;
/** Save-folder identifiers are one argument, never an absolute path or command-line option. */
export function quickPlayWorldId(value:unknown):string{
 if(typeof value!=='string'||!value||value.length>180||value==='.'||value==='..'||value.startsWith('-')||/[\\/\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||/[. ]$/.test(value)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value))throw Error('Choose a saved world with a regular folder name for direct play.');return value;
}
function tokens(value:Argument):string[]{if(typeof value==='string')return[value];if(!value||typeof value!=='object')throw Error('Invalid game arguments.');const values=Array.isArray(value.value)?value.value:[value.value];if(values.some(item=>typeof item!=='string'||item.length>64000))throw Error('Invalid game arguments.');return values;}
/** Capability comes from verified base-game metadata and actual platform rules, never a version-number guess. */
export function quickPlaySupport(metadata:Metadata,evaluate:QuickPlayRuleEvaluator):QuickPlayCapability{
 const unsupported={supported:false,message:'This Minecraft version does not declare direct single-player launch support. Open Minecraft and choose the world from Singleplayer.'};
 try{
  const argumentsList=metadata.arguments?.game;if(!Array.isArray(argumentsList)||argumentsList.length>1000)return unsupported;
  const matches=argumentsList.filter(item=>typeof item!=='string'&&Array.isArray(item?.value)&&item.value.length===2&&item.value[0]==='--quickPlaySingleplayer'&&item.value[1]==='${quickPlaySingleplayer}'&&Array.isArray(item.rules)&&item.rules.some(rule=>rule?.action==='allow'&&rule.features?.is_quick_play_singleplayer===true)&&evaluate(item.rules,singleplayerFeatures)&&!evaluate(item.rules,disabledFeatures));
  if(matches.length!==1)return unsupported;
  const expanded=argumentsList.flatMap(item=>typeof item==='string'||evaluate(item.rules,singleplayerFeatures)?tokens(item):[]),flags=expanded.filter(value=>/^--quickplay/i.test(value)),placeholders=expanded.flatMap(value=>value.match(/\$\{quickPlay[A-Za-z]*\}/g)??[]);
  if(flags.length!==1||flags[0]!=='--quickPlaySingleplayer'||placeholders.length!==1||placeholders[0]!=='${quickPlaySingleplayer}'||expanded[expanded.indexOf('--quickPlaySingleplayer')+1]!=='${quickPlaySingleplayer}')return unsupported;
  return{supported:true,message:'This Minecraft version can open the selected saved world directly.'};
 }catch{return{supported:false,message:'This version’s direct-play arguments could not be validated. Open Minecraft and choose the world from Singleplayer.'};}
}
export function quickPlayExpansion(metadata:Metadata,worldId:string|undefined,evaluate:QuickPlayRuleEvaluator):QuickPlayExpansion{
 if(worldId===undefined)return{features:{...disabledFeatures},values:{}};const folder=quickPlayWorldId(worldId),support=quickPlaySupport(metadata,evaluate);if(!support.supported)throw Error(support.message);return{features:{...singleplayerFeatures},values:{quickPlaySingleplayer:folder}};
}
/** Loader metadata cannot silently replace or duplicate the selected world target. */
export function assertQuickPlayArguments(args:string[],worldId:string){
 const folder=quickPlayWorldId(worldId);if(!Array.isArray(args)||args.length>10000||args.some(value=>typeof value!=='string'))throw Error('The final direct-play arguments are invalid.');const indices=args.flatMap((value,index)=>/^--quickplay/i.test(value)?[index]:[]);
 if(indices.length!==1||args[indices[0]]!=='--quickPlaySingleplayer'||args[indices[0]+1]!==folder)throw Error('The game or loader changed the selected direct-play target. Start Minecraft normally and choose the world instead.');
}
