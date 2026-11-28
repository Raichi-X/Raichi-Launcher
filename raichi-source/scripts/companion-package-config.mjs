import path from 'node:path';

/** electron-builder concatenates resource overrides onto package.json's base. */
export function companionResourceOverrides(folder){
  if(typeof folder!=='string'||!path.isAbsolute(folder))throw Error('Included AI resources need an absolute bundle folder.');
  return [{from:folder,to:'companion-ai',filter:['**/*']}];
}
