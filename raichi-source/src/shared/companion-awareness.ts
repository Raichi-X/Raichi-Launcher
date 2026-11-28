export const companionPages=['home','profiles','profile-details','accounts','bedrock','discover','servers','skins','screenshots','client','store','mission','settings'] as const;
export const companionActionLabels={
 'profile-selected':'Selected a launcher profile','profile-created':'Created a launcher profile','skin-applied':'Applied a skin','skin-cleared':'Reset the local skin','look-applied':'Applied a saved look','look-restored':'Restored a previous look','content-imported':'Imported profile content','content-toggled':'Changed enabled profile content','download-started':'Started a content download','download-canceled':'Canceled a content download','world-created':'Requested a new Minecraft world','launch-started':'Started a Minecraft launch','launch-canceled':'Canceled a Minecraft launch','edition-changed':'Changed Java or Bedrock edition','settings-changed':'Updated launcher preferences'
} as const;
export type CompanionSemanticAction=keyof typeof companionActionLabels;
export interface CompanionAwarenessInput {page:typeof companionPages[number];profileId?:string;action?:CompanionSemanticAction}
export interface CompanionAwareness {page:string;recentActions:{action:string;secondsAgo:number}[];downloads:{active:number;failed:number};game:{state:string;active:boolean}}
export const companionActionForRequest=(channel:string,input:unknown):CompanionSemanticAction|undefined=>{
 if(channel==='profiles:create')return'profile-created';if(channel==='skins:apply')return(input as {skinId?:unknown})?.skinId===null?'skin-cleared':'skin-applied';
 return ({'looks:apply':'look-applied','looks:restore':'look-restored','content:import':'content-imported','content:toggle':'content-toggled','downloads:install':'download-started','downloads:cancel':'download-canceled','worldCreation:start':'world-created','launch:start':'launch-started','launch:cancel':'launch-canceled'} as Record<string,CompanionSemanticAction>)[channel];
};
