import assert from 'node:assert/strict';
import {promises as fs,writeFileSync,utimesSync} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';

const project=path.resolve(import.meta.dirname,'..');
const compiled=await build({absWorkingDir:project,entryPoints:['electron/world-backups.ts'],bundle:true,platform:'node',format:'esm',target:'node24',write:false});
const {WorldBackups,WORLD_BACKUP_LIMITS}=await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const root=await fs.mkdtemp(path.join(project,'.raichi-world-backup-fixtures-'));
if(path.dirname(path.resolve(root))!==project)throw new Error('World backup fixture escaped its workspace.');
let sequence=0,passed=0;
const level=Buffer.from('isolated level.dat fixture');
async function fixture(){const folder=path.join(root,String(++sequence).padStart(3,'0'));const options={savesDirectory:path.join(folder,'saves'),backupDirectory:path.join(folder,'backups')};await fs.mkdir(options.savesDirectory,{recursive:true});return {folder,...options,service:new WorldBackups(options)};}
async function world(f,name='Test World'){const folder=path.join(f.savesDirectory,name);await fs.mkdir(path.join(folder,'region'),{recursive:true});await fs.mkdir(path.join(folder,'empty'));await fs.writeFile(path.join(folder,'level.dat'),level);await fs.writeFile(path.join(folder,'region','r.0.0.mca'),'isolated region data');await fs.writeFile(path.join(folder,'session.lock'),Buffer.from([0,1,2,3]));return folder;}
async function tree(folder){const rows={};async function walk(directory,prefix=''){for(const row of (await fs.readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const key=prefix+row.name,file=path.join(directory,row.name);if(row.isSymbolicLink())rows[key]='LINK';else if(row.isDirectory()){rows[key+'/']='DIR';await walk(file,key+'/');}else rows[key]=createHash('sha256').update(await fs.readFile(file)).digest('hex');}}try{await walk(folder);}catch(error){if(error.code!=='ENOENT')throw error;}return rows;}
async function clean(f){for(const name of await fs.readdir(f.backupDirectory).catch(()=>[])){assert.equal(name.startsWith('.world-'),false,'No backup/restore stages remain.');assert.equal(name.startsWith('.backup-'),false,'No reservation locks remain.');if(name==='.restore-imports')assert.deepEqual(await fs.readdir(path.join(f.backupDirectory,name)),[],'Restore import stage is empty.');}assert.equal((await fs.readdir(f.savesDirectory)).some(name=>name.startsWith('.raichi-world-import-')),false,'No restore commit stages remain.');}
async function manifest(f,id){return JSON.parse(await fs.readFile(path.join(f.backupDirectory,id,'manifest.json'),'utf8'));}
async function putManifest(f,id,value){await fs.writeFile(path.join(f.backupDirectory,id,'manifest.json'),JSON.stringify(value));}
async function test(name,run){await run();passed++;process.stdout.write(`PASS ${name}\n`);}
try{
  await test('manual snapshots preserve source bytes and empty directories, and list exact metadata',async()=>{
    const f=await fixture(),source=await world(f),before=await tree(source),backup=await f.service.create('Test World');
    assert.match(backup.id,/^[a-f0-9-]{36}$/);assert.equal(backup.worldId,'Test World');assert.equal(backup.name,'Test World');assert.equal(backup.files,3);assert.equal(backup.bytes,level.length+Buffer.byteLength('isolated region data')+4);assert.ok(Number.isFinite(Date.parse(backup.created)));
    assert.deepEqual(await tree(source),before);assert.deepEqual(await tree(path.join(f.backupDirectory,backup.id,'world','Test World')),before);assert.deepEqual(await f.service.list(),[backup]);assert.deepEqual(await f.service.list('Other World'),[]);assert.deepEqual(await f.service.list('Test World'),[backup]);
    const stored=await manifest(f,backup.id);assert.equal(stored.schema,2);assert.equal(stored.backup.reason,'manual');assert.equal(stored.entries.length,3);assert.deepEqual(stored.directories,['empty','region']);assert.ok(stored.entries.every(row=>/^[a-f0-9]{64}$/.test(row.sha256)));await clean(f);
  });
  await test('restore creates unique copies and preserves both existing world and saved snapshot',async()=>{
    const f=await fixture(),source=await world(f),before=await tree(source),backup=await f.service.create('Test World'),backupBefore=await tree(f.backupDirectory);
    await fs.writeFile(path.join(source,'region','r.0.0.mca'),'newer live world content');const live=await tree(source);
    assert.deepEqual(await f.service.restore(backup.id),{imported:1,skipped:0,warnings:[]});assert.deepEqual(await tree(path.join(f.savesDirectory,'Test World (2)')),before);assert.deepEqual(await tree(source),live);
    assert.equal((await f.service.restore(backup.id)).imported,1);assert.deepEqual(await tree(path.join(f.savesDirectory,'Test World (3)')),before);
    const after=await tree(f.backupDirectory);for(const [key,value] of Object.entries(backupBefore))assert.equal(after[key],value);await clean(f);
  });
  await test('independent instances serialize snapshot and restore operations without overwriting names',async()=>{
    const f=await fixture();await world(f);const second=new WorldBackups(f);const backups=await Promise.all([f.service.create('Test World'),second.create('Test World'),f.service.create('Test World')]);assert.equal(new Set(backups.map(row=>row.id)).size,3);assert.equal((await second.list()).length,3);
    const results=await Promise.all([f.service.restore(backups[0].id),second.restore(backups[0].id)]);assert.equal(results.reduce((total,row)=>total+row.imported,0),2);assert.deepEqual((await fs.readdir(f.savesDirectory)).sort(),['Test World','Test World (2)','Test World (3)']);await clean(f);
  });
  await test('world and backup IDs reject traversal, reserved names and arbitrary paths before copying',async()=>{
    const f=await fixture();await world(f);const before=await tree(f.savesDirectory);
    for(const name of ['../outside','..','C:/outside','world\\nested','CON','NUL.dat','trailing.','trailing ','bad:stream','bad\0name']){assert.throws(()=>f.service.create(name));assert.throws(()=>f.service.list(name));}
    for(const id of ['../outside','C:/outside',randomUUID()+'/../outside','not-a-backup','00000000-0000-0000-0000-000000000000'])assert.throws(()=>f.service.restore(id));
    assert.deepEqual(await tree(f.savesDirectory),before);assert.throws(()=>new WorldBackups({savesDirectory:f.savesDirectory,backupDirectory:path.join(f.savesDirectory,'backups')}),/separate/);assert.throws(()=>new WorldBackups({savesDirectory:'relative',backupDirectory:f.backupDirectory}),/absolute/);
  });
  await test('unrecognized worlds fail without creating an incomplete backup',async()=>{
    const f=await fixture();await fs.mkdir(path.join(f.savesDirectory,'Not a world'));await assert.rejects(f.service.create('Not a world'));assert.deepEqual(await f.service.list(),[]);await clean(f);
  });
  await test('a corrupt manifest is rejected and preserved by both listing and restore',async()=>{
    const f=await fixture();await world(f);const backup=await f.service.create('Test World'),file=path.join(f.backupDirectory,backup.id,'manifest.json');await fs.writeFile(file,'{corrupt original');const before=await tree(f.savesDirectory);await assert.rejects(f.service.list(),/corrupt/);await assert.rejects(f.service.restore(backup.id),/corrupt/);assert.equal(await fs.readFile(file,'utf8'),'{corrupt original');assert.deepEqual(await tree(f.savesDirectory),before);await clean(f);
  });
  for(const [name,change] of [
    ['traversal file paths',m=>{m.entries[0].path='../outside';}],
    ['traversal folder paths',m=>{m.directories.push('../outside');}],
    ['duplicate paths',m=>{m.entries[1].path=m.entries[0].path;}],
    ['case-colliding folders',m=>{m.directories.push('REGION');}],
    ['missing parent folders',m=>{m.directories=m.directories.filter(value=>value!=='region');}],
    ['unknown schema',m=>{m.schema=99;}],
    ['conflicting identifier',m=>{m.backup.id=randomUUID();}],
    ['unsafe original world name',m=>{m.backup.worldId='../outside';m.backup.name='../outside';}],
    ['inconsistent bytes',m=>{m.backup.bytes++;}],
    ['invalid checksum',m=>{m.entries[0].sha256='bad';}],
    ['excessive file count',m=>{m.backup.files=WORLD_BACKUP_LIMITS.paths+1;}],
    ['excessive file size',m=>{m.entries[0].size=WORLD_BACKUP_LIMITS.fileBytes+1;}],
    ['unexpected manifest properties',m=>{m.source='C:/outside';}],
  ])await test(`manifest rejects ${name}`,async()=>{const f=await fixture();await world(f);const backup=await f.service.create('Test World'),saved=await manifest(f,backup.id);change(saved);await putManifest(f,backup.id,saved);const before=await tree(f.savesDirectory);await assert.rejects(f.service.restore(backup.id));assert.deepEqual(await tree(f.savesDirectory),before);await clean(f);});
  await test('changed payload bytes fail checksum verification, with no restore or source loss',async()=>{
    const f=await fixture();await world(f);const backup=await f.service.create('Test World'),file=path.join(f.backupDirectory,backup.id,'world','Test World','region','r.0.0.mca'),bytes=await fs.readFile(file);bytes[0]^=1;await fs.writeFile(file,bytes);const before=await tree(f.savesDirectory),saved=await tree(f.backupDirectory);await assert.rejects(f.service.restore(backup.id),/checksum/);assert.deepEqual(await tree(f.savesDirectory),before);assert.deepEqual(await tree(f.backupDirectory),saved);await clean(f);
  });
  for(const action of ['extra file','missing file','extra directory'])await test(`restore rejects ${action} outside manifest`,async()=>{
    const f=await fixture();await world(f);const backup=await f.service.create('Test World'),data=path.join(f.backupDirectory,backup.id,'world','Test World');if(action==='extra file')await fs.writeFile(path.join(data,'extra'),'unlisted');else if(action==='extra directory')await fs.mkdir(path.join(data,'unlisted'));else await fs.rm(path.join(data,'session.lock'));const before=await tree(f.savesDirectory);await assert.rejects(f.service.restore(backup.id),/manifest|missing|changed/);assert.deepEqual(await tree(f.savesDirectory),before);await clean(f);
  });
  await test('source junctions and linked world ancestors are rejected without reading their targets',async()=>{
    const f=await fixture(),source=await world(f),external=path.join(f.folder,'external');await fs.mkdir(external);await fs.writeFile(path.join(external,'keep.txt'),'external sentinel');await fs.symlink(external,path.join(source,'linked'),process.platform==='win32'?'junction':'dir');await assert.rejects(f.service.create('Test World'),/link|junction/);assert.equal(await fs.readFile(path.join(external,'keep.txt'),'utf8'),'external sentinel');assert.deepEqual(await f.service.list(),[]);
    await fs.symlink(source,path.join(f.savesDirectory,'Alias'),process.platform==='win32'?'junction':'dir');await assert.rejects(f.service.create('Alias'),/link|junction/);await clean(f);
  });
  await test('redirected backup roots and committed backup payloads are rejected without changes outside',async()=>{
    const f=await fixture(),source=await world(f),backup=await f.service.create('Test World'),payload=path.join(f.backupDirectory,backup.id,'world','Test World');await fs.rename(payload,path.join(f.folder,'external'));await fs.symlink(path.join(f.folder,'external'),payload,process.platform==='win32'?'junction':'dir');const outside=await tree(path.join(f.folder,'external'));await assert.rejects(f.service.restore(backup.id),/link|junction/);assert.deepEqual(await tree(path.join(f.folder,'external')),outside);
    const redirected=path.join(f.folder,'redirected-backups');await fs.symlink(f.backupDirectory,redirected,process.platform==='win32'?'junction':'dir');await assert.rejects(new WorldBackups({...f,backupDirectory:redirected}).list(),/link|junction/);assert.ok((await tree(source))['level.dat']);await clean(f);
  });
  await test('sparse oversized source files and markers are rejected before copying',async()=>{
    const f=await fixture(),source=await world(f),large=path.join(source,'large.mca');await fs.writeFile(large,'');if(process.platform==='win32')execFileSync('fsutil.exe',['sparse','setflag',large],{windowsHide:true});await fs.truncate(large,WORLD_BACKUP_LIMITS.fileBytes+1);await assert.rejects(f.service.create('Test World'),/size limit/);await fs.rm(large);await fs.truncate(path.join(source,'level.dat'),32*1024*1024+1);await assert.rejects(f.service.create('Test World'),/level.dat/);assert.deepEqual(await f.service.list(),[]);await clean(f);
  });
  await test('a source changed after an earlier file was copied invalidates the complete snapshot',async()=>{
    const f=await fixture(),source=await world(f),trigger=path.join(source,'region','r.0.0.mca'),marker=path.join(source,'level.dat'),original=fs.open;let changed=false;
    fs.open=async(file,...args)=>{const handle=await original(file,...args);if(file===trigger&&args[0]==='r'){const stream=handle.createReadStream.bind(handle);handle.createReadStream=options=>{const input=stream(options);input.once('data',()=>{const modified=Buffer.from(level);modified[0]^=1;writeFileSync(marker,modified);const later=new Date(Date.now()+1000);utimesSync(marker,later,later);changed=true;});return input;};}return handle;};
    try{await assert.rejects(f.service.create('Test World'),/changed/);}finally{fs.open=original;}
    assert.equal(changed,true);assert.deepEqual(await f.service.list(),[]);assert.equal((await fs.readFile(marker))[0],level[0]^1,'The external source edit is preserved.');await clean(f);
  });
  await test('copy and final-commit failures clean all backup stages and preserve source worlds',async()=>{
    const f=await fixture(),source=await world(f),before=await tree(source),originalOpen=fs.open,originalRename=fs.rename;
    fs.open=async(file,...args)=>{if(args[0]==='wx'&&file.includes('.world-backup-')&&file.endsWith('level.dat'))throw Object.assign(Error('fixture disk full'),{code:'ENOSPC'});return originalOpen(file,...args);};
    try{await assert.rejects(f.service.create('Test World'),/disk full/);}finally{fs.open=originalOpen;}assert.deepEqual(await tree(source),before);assert.deepEqual(await f.service.list(),[]);await clean(f);
    fs.rename=async(from,to)=>{if(path.basename(from).startsWith('.world-backup-'))throw Object.assign(Error('fixture commit denied'),{code:'EACCES'});return originalRename(from,to);};
    try{await assert.rejects(f.service.create('Test World'),/commit denied/);}finally{fs.rename=originalRename;}assert.deepEqual(await tree(source),before);assert.deepEqual(await f.service.list(),[]);await clean(f);
  });
  await test('failed restore commit preserves backup and live saves, and cleans both staging systems',async()=>{
    const f=await fixture();await world(f);const backup=await f.service.create('Test World'),before=await tree(f.savesDirectory),saved=await tree(path.join(f.backupDirectory,backup.id)),original=fs.rename;
    fs.rename=async(from,to)=>{if(path.dirname(from)===path.join(f.backupDirectory,'.restore-imports'))throw Object.assign(Error('fixture restore denied'),{code:'EACCES'});return original(from,to);};
    try{await assert.rejects(f.service.restore(backup.id),/restore denied/);}finally{fs.rename=original;}
    assert.deepEqual(await tree(f.savesDirectory),before);assert.deepEqual(await tree(path.join(f.backupDirectory,backup.id)),saved);await clean(f);
  });
  await test('catalog capacity blocks additional snapshots without replacing a saved backup',async()=>{
    const f=await fixture();await world(f);const backup=await f.service.create('Test World'),first=path.join(f.backupDirectory,backup.id),meta=await manifest(f,backup.id);
    for(let index=1;index<WORLD_BACKUP_LIMITS.backups;index++){const id=randomUUID(),copy=path.join(f.backupDirectory,id);await fs.cp(first,copy,{recursive:true,errorOnExist:true,force:false});await putManifest(f,id,{...meta,backup:{...meta.backup,id}});}
    assert.equal((await f.service.list()).length,WORLD_BACKUP_LIMITS.backups);await assert.rejects(f.service.create('Test World'),/catalog is full/);assert.equal((await f.service.list()).length,WORLD_BACKUP_LIMITS.backups);await clean(f);
  });
  console.log(JSON.stringify({result:'PASS',checks:passed,scope:'Real generated local snapshots and restore-as-copy, metadata and byte preservation, empty folders, concurrent services, traversal/corruption/hash rejection, Windows junctions, source mutation, limits, failed-copy/commit cleanup and catalog capacity. No installed game or user world was read.'},null,2));
}finally{await fs.rm(root,{recursive:true,force:true});}

