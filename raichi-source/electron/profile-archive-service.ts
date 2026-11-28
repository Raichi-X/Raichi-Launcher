import {randomUUID} from 'node:crypto';
import type {ProfileArchiveReview} from '../src/shared/contracts';
import type {Repository} from './repository';
import {exportProfileArchive,inspectProfileArchive,type ProfileArchiveSummary,type PortableProfile} from './profile-archives';

interface ArchiveDialogs {pick:()=>Promise<string|undefined>;save:(name:string)=>Promise<string|undefined>}
type Review={archive:string;summary:ProfileArchiveSummary;expires:number;busy:boolean};
/** Native dialogs own file paths; renderer messages can only redeem short-lived review tickets. */
export class ProfileArchiveService {
  private reviews=new Map<string,Review>();
  constructor(private repository:Repository,private dialogs:ArchiveDialogs,private writeContent:<T>(profileId:string,operation:()=>Promise<T>)=>Promise<T>,private now=()=>Date.now()){}
  async inspect():Promise<ProfileArchiveReview|undefined>{
    const archive=await this.dialogs.pick();if(!archive)return;
    const summary=await inspectProfileArchive(archive),ticket=randomUUID();
    for(const [key,row]of this.reviews)if(row.expires<this.now())this.reviews.delete(key);
    if(this.reviews.size>=16)this.reviews.delete(this.reviews.keys().next().value!);
    this.reviews.set(ticket,{archive,summary,expires:this.now()+5*60*1000,busy:false});
    return {ticket,name:summary.profile.name,version:summary.profile.version,loader:summary.profile.loader,files:summary.files.length,bytes:summary.bytes};
  }
  async import(input:unknown){
    const value=input as {ticket?:unknown;name?:unknown};
    if(!value||typeof value.ticket!=='string'||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||/[\x00-\x1f\x7f]/.test(value.name))throw new Error('Choose a profile archive and a name between 1 and 80 characters.');
    const review=this.reviews.get(value.ticket);
    if(!review||review.expires<this.now()){this.reviews.delete(value.ticket);throw new Error('This profile archive review expired. Choose the archive again.');}
    if(review.busy)throw new Error('This profile archive is already being imported.');
    review.busy=true;
    try{const result=await this.repository.importArchive(review.archive,value.name.trim(),review.summary);this.reviews.delete(value.ticket);return result;}finally{review.busy=false;}
  }
  async export(input:unknown){
    const value=input as {profileId?:unknown;selectedPaths?:unknown};
    if(!value||typeof value.profileId!=='string'||!Array.isArray(value.selectedPaths)||value.selectedPaths.length>2000||value.selectedPaths.some(name=>typeof name!=='string'||name.length>350))throw new Error('Choose a profile and the content files to export.');
    const current=this.repository.profile(value.profileId),profile:PortableProfile={name:current.name,version:current.version,loader:current.loader.toLowerCase() as PortableProfile['loader'],client:current.client,loaderVersion:current.launch?.loaderVersion??''};
    const name=current.name.replace(/[\\/:<>"|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'Raichi profile';
    const destination=await this.dialogs.save(name+'.raichi.zip');if(!destination)return {saved:false};
    return this.writeContent(current.id,async()=>{const result=await exportProfileArchive({gameDirectory:current.gameDirectory,profile,destination,selectedPaths:value.selectedPaths as string[]});return {saved:true,files:result.files.length};});
  }
}
