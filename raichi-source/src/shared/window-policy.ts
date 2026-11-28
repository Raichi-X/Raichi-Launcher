export type GameWindowBehavior='hide'|'minimize'|'keep';
export interface WindowPolicyPreferences {gameWindowBehavior:GameWindowBehavior;focusLauncherAfterGame:boolean}
export const defaultWindowPolicy:WindowPolicyPreferences={gameWindowBehavior:'minimize',focusLauncherAfterGame:true};
export function windowPolicyPreferences(value:unknown):WindowPolicyPreferences{
  const fields=value&&typeof value==='object'?value as Record<string,unknown>:{};
  return {gameWindowBehavior:typeof fields.gameWindowBehavior==='string'&&['hide','minimize','keep'].includes(fields.gameWindowBehavior)?fields.gameWindowBehavior as GameWindowBehavior:defaultWindowPolicy.gameWindowBehavior,focusLauncherAfterGame:typeof fields.focusLauncherAfterGame==='boolean'?fields.focusLauncherAfterGame:true};
}
