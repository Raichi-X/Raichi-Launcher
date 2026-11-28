import path from'node:path';import{promises as fs}from'node:fs';import{safeDirectory}from'./game/files';import{randomUUID}from'node:crypto';import type{Repository}from'./repository';import type{Profile}from'../src/shared/contracts';import type{ProfileDirectoryMode,ProfileDirectoryReview,ProfileDirectoryResult}from'../src/shared/profile-directory';import{inspectDirectory,copyDirectorySnapshot,holdDirectoryWorlds,directoryAbsent,directoryKey,directoriesOverlap,type DirectorySnapshot}from'./directory-copy';import{plainWorldPath}from'./world-paths';import{moveRecoveryItem}from'./recovery-move';
const excluded=['assets','libraries','versions','runtime','webcache','logs','crash-reports','natives'];const binding=(p:Profile)=>[p.id,directoryKey(p.gameDirectory),p.version,p.loader,p.privateContent,p.independentSettings,p.shareContent].join('|');
interface Review{view:ProfileDirectoryReview;profile:Profile;snapshot?:DirectorySnapshot;expires:number;busy:boolean}
interface Options{now?:()=>number;move?:(source:string,destination:string)=>Promise<void>;worldLease?:Parameters<typeof holdDirectoryWorlds>[1]}
export class ProfileDirectoryService{
 private reviews=new Map<string,Review>();private now:()=>number;private move:(source:string,destination:string)=>Promise<void>;
 constructor(private repository:Repository,private guard:<T>(operation:()=>Promise<T>)=>Promise<T>,private pick:(mode:'copy'|'existing')=>Promise<string|undefined>,private options:Options={}){this.now=options.now??Date.now;this.move=options.move??moveRecoveryItem;}
 private frozen(id:string){if(typeof id!=='string'||id.length>100)throw Error('Choose an existing profile.');return structuredClone(this.repository.profile(id));}
 private async checkSeparation(profile: Profile, destination: string) {
  if (profile.privateContent) throw Error('This profile already uses its own folder.');
  if (this.repository.snapshot().profiles.some(row => directoriesOverlap(row.gameDirectory, destination))) {
   throw Error('The version folder overlaps an existing profile folder. Existing files were kept.');
  }
  if (!await directoryAbsent(destination)) {
   throw Error('This profile’s version folder already exists. Review it with Use existing private folder.');
  }
 }
 private remember(profile: Profile, view: ProfileDirectoryReview, snapshot?: DirectorySnapshot) {
  for (const [ticket, row] of this.reviews) {
   if (row.expires < this.now() && !row.busy) this.reviews.delete(ticket);
  }
  if (this.reviews.size >= 8) throw Error('Close an older folder review first.');
  this.reviews.set(view.ticket, {view, profile, snapshot, expires: this.now() + 600_000, busy: false});
  return structuredClone(view);
 }
 private async reviewSeparation(profile: Profile) {
  return this.guard(async () => {
   if (binding(this.frozen(profile.id)) !== binding(profile)) throw Error('The selected profile changed. Review it again.');
   const destination = this.repository.privateProfilePath(profile);
   await this.checkSeparation(profile, destination);
   return this.remember(profile, {
    ticket: randomUUID(), mode: 'separate', profileName: profile.name, source: profile.gameDirectory,
    destination, files: 0, bytes: 0, worlds: 0, excluded: [],
   });
  });
 }
 private async separate(row: Review): Promise<ProfileDirectoryResult> {
  const {destination} = row.view;
  await this.checkSeparation(row.profile, destination);
  await safeDirectory(path.dirname(destination));
  await fs.mkdir(destination);
  const created = await plainWorldPath(destination);
  try {
   if (binding(this.frozen(row.profile.id)) !== binding(row.profile)) throw Error('The profile changed during this operation. Review it again.');
   await this.repository.setProfileDirectory(row.profile.id, row.profile.gameDirectory, destination, true, true);
  } catch (error) {
   // Roll back only the empty directory created by this operation.
   const current = await plainWorldPath(destination).catch(() => undefined);
   if (current?.dev === created.dev && current.ino === created.ino) await fs.rmdir(destination).catch(() => {});
   throw error;
  }
  this.reviews.delete(row.view.ticket);
  return {
   profileId: row.profile.id, directory: destination,
   message: 'Separate version folder created. Use Bring compatible content to review published releases from the previous shared folder.',
  };
 }
 async review(input:{profileId:string;mode:ProfileDirectoryMode}):Promise<ProfileDirectoryReview|undefined>{if(!['separate','copy','existing','shared'].includes(input?.mode))throw Error('Choose a profile folder operation.');const profile=this.frozen(input.profileId);if(input.mode==='separate')return this.reviewSeparation(profile);const picked=input.mode==='shared'?this.repository.snapshot().preferences.linkedDirectory:await this.pick(input.mode);if(!picked)return;return this.guard(async()=>{if(binding(this.frozen(profile.id))!==binding(profile))throw Error('The selected profile changed. Review it again.');const parent=await plainWorldPath(picked);if(!parent.isDirectory())throw Error('Choose a regular local folder.');const base=profile.name.replace(/[^\p{L}\p{N}_. -]/gu,'-').replace(/[. ]+$/,'').slice(0,40)||'Profile',destination=input.mode==='copy'?path.join(picked,'Raichi-'+base+'-'+randomUUID().slice(0,8)):path.resolve(picked);if(directoryKey(destination)===directoryKey(profile.gameDirectory))throw Error('This profile already uses that Minecraft folder.');if(directoriesOverlap(profile.gameDirectory,destination)||directoryKey(destination)===directoryKey(this.repository.directory))throw Error('Choose a separate Minecraft folder.');const snapshot=await inspectDirectory(input.mode==='copy'?profile.gameDirectory:destination,excluded),held=await holdDirectoryWorlds(snapshot,this.options.worldLease);try{held.assertHeld();const current=await inspectDirectory(snapshot.root,excluded);if(current.revision!==snapshot.revision)throw Error('The folder changed during review. Try again when it is closed.');return this.remember(profile,{ticket:randomUUID(),mode:input.mode,profileName:profile.name,source:profile.gameDirectory,destination,files:snapshot.files,bytes:snapshot.bytes,worlds:held.count,excluded:snapshot.excluded},snapshot);}finally{await held.release();}});}
 async apply(input:{ticket:string}):Promise<ProfileDirectoryResult>{const row=this.reviews.get(input?.ticket);if(!row||row.expires<this.now())throw Error('This folder review expired. Open a new review.');if(row.busy)throw Error('This folder change is already running.');row.busy=true;try{return await this.guard(async()=>{if(row.expires<this.now())throw Error('This folder review expired. Open a new review.');if(binding(this.frozen(row.profile.id))!==binding(row.profile))throw Error('The profile changed since review. Its original folder was preserved.');if(row.view.mode==='separate')return this.separate(row);const snapshot=row.snapshot;if(!snapshot)throw Error('Open a new folder review.');const held=await holdDirectoryWorlds(snapshot,this.options.worldLease);let stage='';try{held.assertHeld();const current=await inspectDirectory(snapshot.root,excluded);if(current.revision!==snapshot.revision||current.identity.dev!==snapshot.identity.dev||current.identity.ino!==snapshot.identity.ino)throw Error('The folder changed since review. Nothing was switched.');if(row.view.mode==='copy'){if(!await directoryAbsent(row.view.destination))throw Error('The new destination already exists. It was preserved.');stage=path.join(path.dirname(row.view.destination),'.raichi-copy-'+randomUUID());await copyDirectorySnapshot(snapshot,stage);held.assertHeld();if((await inspectDirectory(snapshot.root,excluded)).revision!==snapshot.revision)throw Error('The source changed during copying. Its original was preserved.');await this.move(stage,row.view.destination);stage='';}if(binding(this.frozen(row.profile.id))!==binding(row.profile))throw Error('The profile changed during this operation. Its original folder was preserved.');await this.repository.setProfileDirectory(row.profile.id,row.profile.gameDirectory,row.view.destination,row.view.mode!=='shared');this.reviews.delete(input.ticket);return{profileId:row.profile.id,directory:row.view.destination,message:row.view.mode==='copy'?'Profile switched to its verified private copy. The original Minecraft folder was kept.':row.view.mode==='existing'?'Profile now uses the chosen private folder. Its previous folder was kept.':'Profile reconnected to the linked Minecraft folder. Its previous private folder was kept.'};}catch(error){const message=error instanceof Error?error.message:'The folder change could not finish.';throw Error(message+(stage?' Incomplete copy kept at '+stage+'.':row.view.mode==='copy'&&!await directoryAbsent(row.view.destination)?' The copied folder is kept at '+row.view.destination+'.':''));}finally{await held.release();}});}finally{row.busy=false;}}
 release(input:{ticket:string}){const row=this.reviews.get(input?.ticket);if(row?.busy)throw Error('Wait for the folder change to finish.');this.reviews.delete(input?.ticket);}
}
