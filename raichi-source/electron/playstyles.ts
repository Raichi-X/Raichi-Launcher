import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {Repository} from './repository';
import type {Installations} from './content/installations';
import {hashFile,gameDirectoryKey} from './game/files';
import {recipeFor} from '../src/shared/playstyle-recipes';
import type {PlaystyleInstallReview} from '../src/shared/playstyles';

export class PlaystylesService {
  private reviews=new Map<string,{profileId:string;expires:number}>();
  constructor(private repository:Repository,private installations:Installations){}

  private pending(profileId:string){
    const profile=this.repository.profile(profileId),membership=profile.playstyle;
    if(membership?.recipe?.state!=='pending')throw Error('Choose a Playstyle with a preset waiting for installation.');
    this.repository.playstyleParent(membership.parentId);
    const recipe=recipeFor(membership.category,profile.version,profile.loader);
    if(!recipe||recipe.id!==membership.recipe.id||recipe.revision!==membership.recipe.revision)throw Error('The original recipe is no longer available. You can create a base setup and keep this folder.');
    return {profile,recipe};
  }

  async review(profileId:string):Promise<PlaystyleInstallReview>{
    const {recipe}=this.pending(profileId);
    const plan=await this.installations.planPlaystyle(profileId,recipe);
    for(const [id,review] of this.reviews)if(review.expires<Date.now())this.reviews.delete(id);
    if(this.reviews.size>=24)this.reviews.delete(this.reviews.keys().next().value!);
    this.reviews.set(plan.id,{profileId,expires:Date.parse(plan.expires)});
    return {ticket:plan.id,plan};
  }

  async install(ticket:string){
    const review=this.reviews.get(ticket);
    if(!review||review.expires<Date.now())throw Error('The recipe review expired. Review the downloads again.');
    this.pending(review.profileId);
    this.reviews.delete(ticket);
    return this.installations.install(ticket);
  }

  async finish(id:string){
    const stored=this.repository.profile(id);
    if(stored.playstyle?.recipe?.state==='installed')return stored;
    const {profile:current,recipe}=this.pending(id),profile=structuredClone(current);
    const mods=path.join(profile.gameDirectory,'mods');
    if(path.relative(mods,gameDirectoryKey(mods)))throw Error('Choose a setup whose mods folder does not use links.');
    for(const pinned of recipe.files){
      const file=path.join(mods,pinned.name),stat=await fs.lstat(file).catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
      if(!stat?.isFile()||stat.isSymbolicLink()||stat.size!==pinned.size||await hashFile(file,'sha512')!==pinned.sha512)throw Error(`${pinned.name} is missing or changed. Review the preset downloads again.`);
    }
    return this.repository.finishPlaystyle(id,profile);
  }
}
