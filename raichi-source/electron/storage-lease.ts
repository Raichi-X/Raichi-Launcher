import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

export interface StorageFileLease {assertHeld:()=>void;release:()=>Promise<void>}
/** Denies writers while allowing our reviewed rename/unlink. Nothing is written through this helper. */
export async function acquireStorageFileLease(files:string[]):Promise<StorageFileLease>{
  if(!Array.isArray(files)||files.length>64||files.some(file=>typeof file!=='string'||!path.isAbsolute(file)||file.length>4096||/[\x00-\x1f]/.test(file)))throw new Error('Choose at most 64 reviewed temporary files.');
  if(!files.length)return {assertHeld(){},async release(){}};
  if(process.platform!=='win32')throw new Error('Protected cache cleanup requires Windows file-lock support.');
  for(const file of files){const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('A temporary file changed or is linked. Scan storage again.');}
  const script=`$ErrorActionPreference='Stop';$leases=[System.Collections.Generic.List[System.IO.FileStream]]::new();try{$paths=ConvertFrom-Json -InputObject ([Console]::ReadLine());if($paths.Count -lt 1 -or $paths.Count -gt 64){throw 'Invalid file count'};foreach($file in $paths){$lease=[System.IO.FileStream]::new([string]$file,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,([System.IO.FileShare]::Read -bor [System.IO.FileShare]::Delete),4096,[System.IO.FileOptions]::None);$leases.Add($lease)};[Console]::WriteLine('RAICHI_STORAGE_LOCK_READY');[Console]::Out.Flush();[void][Console]::ReadLine()}catch{[Console]::WriteLine('RAICHI_STORAGE_LOCK_BUSY');[Console]::Out.Flush();exit 2}finally{foreach($lease in $leases){$lease.Dispose()}}`;
  const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});let stopped=false,released=false,ready=false;
  child.once('exit',()=>{stopped=true;});child.once('error',()=>{stopped=true;});child.stderr.on('data',()=>{});
  try{await new Promise<void>((resolve,reject)=>{let output='';const timer=setTimeout(()=>{child.kill();reject(new Error('Temporary-file lock checks timed out. Retry after downloads finish.'));},12000),fail=()=>{if(ready)return;clearTimeout(timer);reject(new Error('A selected temporary file is still open or changing. Finish downloads, then scan again.'));};child.once('error',fail);child.once('exit',fail);child.stdin.on('error',fail);child.stdout.on('data',chunk=>{output=(output+chunk.toString()).slice(-500);if(output.includes('RAICHI_STORAGE_LOCK_READY')){ready=true;clearTimeout(timer);resolve();}else if(output.includes('RAICHI_STORAGE_LOCK_BUSY'))fail();});child.stdin.write(JSON.stringify(files)+'\n');});}
  catch(error){child.kill();throw error;}
  return {assertHeld(){if(released||stopped||child.exitCode!==null)throw new Error('The temporary-file protection ended. No further files were removed.');},async release(){if(released)return;released=true;if(stopped)return;await new Promise<void>(resolve=>{const timer=setTimeout(()=>{child.kill();resolve();},3000);child.once('exit',()=>{clearTimeout(timer);resolve();});child.stdin.end('release\n');});}};
}
