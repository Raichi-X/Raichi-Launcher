import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {deflateRawSync,gzipSync} from 'node:zlib';
import {build} from 'esbuild';

// All worlds, malformed archives and destination saves are generated under this
// process's private temporary directory. No installed Minecraft path is read.
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const compiled=await build({absWorkingDir:project,entryPoints:['electron/world-import.ts'],bundle:true,platform:'node',format:'esm',target:'node24',write:false});
const {importWorlds,WORLD_IMPORT_LIMITS}=await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const root=await fs.mkdtemp(path.join(project,'.raichi-world-import-fixtures-'));
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let value=0xffffffff;for(const byte of bytes)value=crcTable[(value^byte)&255]^(value>>>8);return (value^0xffffffff)>>>0;}
function nbtString(value){const bytes=Buffer.from(value),length=Buffer.alloc(2);length.writeUInt16BE(bytes.length);return Buffer.concat([length,bytes]);}
const level=gzipSync(Buffer.concat([Buffer.from([10,0,0,10]),nbtString('Data'),Buffer.from([8]),nbtString('LevelName'),nbtString('Isolated import fixture'),Buffer.from([0,0])]));

function zip(rows){
  const payload=[],directory=[];let offset=0;
  for(const row of rows){
    const name=Buffer.from(row.name),localName=Buffer.from(row.localName??row.name),body=Buffer.from(row.body??''),method=row.method??8;
    const packed=method===0?body:deflateRawSync(body),size=row.size??body.length,crc=row.crc??crc32(body),flags=row.flags??0x800;
    const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(flags,6);local.writeUInt16LE(method,8);
    if(!(flags&8)){local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(size,22);}
    local.writeUInt16LE(localName.length,26);
    const descriptor=flags&8?Buffer.alloc(row.signedDescriptor===false?12:16):Buffer.alloc(0);
    if(descriptor.length){const skip=descriptor.length===16?4:0;if(skip)descriptor.writeUInt32LE(0x08074b50);descriptor.writeUInt32LE(row.descriptorCRC??crc,skip);descriptor.writeUInt32LE(packed.length,skip+4);descriptor.writeUInt32LE(size,skip+8);}
    const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x0314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags,8);central.writeUInt16LE(method,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(size,24);central.writeUInt16LE(name.length,28);
    central.writeUInt32LE(row.attributes??((row.name.endsWith('/')?0o040755:0o100644)<<16)>>>0,38);central.writeUInt32LE(row.offset??offset,42);
    payload.push(local,localName,packed,descriptor);directory.push(central,name);offset+=local.length+localName.length+packed.length+descriptor.length;
  }
  const central=Buffer.concat(directory),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(rows.length,8);end.writeUInt16LE(rows.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...payload,central,end]);
}
let sequence=0,passed=0;
async function fixture(){const directory=path.join(root,String(++sequence).padStart(3,'0'));await fs.mkdir(path.join(directory,'sources'),{recursive:true});return {directory,sources:path.join(directory,'sources'),savesDirectory:path.join(directory,'saves'),stagingDirectory:path.join(directory,'staging')};}
async function world(folder){await fs.mkdir(path.join(folder,'region'),{recursive:true});await fs.mkdir(path.join(folder,'empty'));await fs.writeFile(path.join(folder,'level.dat'),level);await fs.writeFile(path.join(folder,'region','r.0.0.mca'),'isolated region fixture');await fs.writeFile(path.join(folder,'session.lock'),Buffer.from([0,1,2,3]));return folder;}
async function snapshot(folder){
  const result={};
  async function walk(current,prefix=''){for(const row of (await fs.readdir(current,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const relative=prefix+row.name,full=path.join(current,row.name);if(row.isSymbolicLink())result[relative]='LINK:'+await fs.readlink(full);else if(row.isDirectory()){result[relative+'/']='DIR';await walk(full,relative+'/');}else result[relative]=createHash('sha256').update(await fs.readFile(full)).digest('hex');}}
  try{await walk(folder);}catch(error){if(error.code!=='ENOENT')throw error;}return result;
}
async function clean(f){assert.deepEqual(await fs.readdir(f.stagingDirectory).catch(error=>{if(error.code==='ENOENT')return [];throw error;}),[],'staging must be empty');assert.equal((await fs.readdir(f.savesDirectory).catch(()=>[])).some(name=>name.startsWith('.raichi-world-import-')),false,'no commit locks or temporary worlds remain');}
async function test(name,fn){await fn();passed++;process.stdout.write(`PASS ${name}\n`);}
async function rejectedZip(name,rows){
  await test(name,async()=>{const f=await fixture(),file=path.join(f.sources,'Rejected.zip');await fs.mkdir(f.savesDirectory);await fs.writeFile(path.join(f.savesDirectory,'existing.txt'),'preserve existing saves');await fs.writeFile(file,zip(rows));const before=await snapshot(f.directory);const result=await importWorlds({...f,sources:[file]});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.ok(result.warnings.length);assert.deepEqual(await snapshot(f.sources),Object.fromEntries(Object.entries(before).filter(([key])=>key.startsWith('sources/')&&key!=='sources/').map(([key,value])=>[key.slice(8),value])));assert.equal(await fs.readFile(path.join(f.savesDirectory,'existing.txt'),'utf8'),'preserve existing saves');assert.deepEqual(await fs.readdir(f.savesDirectory),['existing.txt']);await clean(f);});
}
try{
  await test('folder copy preserves all source bytes, empty directories and existing case-insensitive names',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'My World'));await fs.mkdir(path.join(f.savesDirectory,'my world'),{recursive:true});await fs.writeFile(path.join(f.savesDirectory,'my world','keep.txt'),'existing world');await fs.mkdir(path.join(f.savesDirectory,'My World (2)'));
    const sourceBefore=await snapshot(source),existingBefore=await snapshot(f.savesDirectory);const result=await importWorlds({...f,sources:[source]});assert.deepEqual(result,{imported:1,skipped:0,warnings:[]});assert.deepEqual(await snapshot(path.join(f.savesDirectory,'My World (3)')),sourceBefore);assert.deepEqual(await snapshot(source),sourceBefore);for(const [key,value] of Object.entries(existingBefore))assert.equal((await snapshot(f.savesDirectory))[key],value);await clean(f);
  });
  await test('level.dat selection and duplicate folder selection import one copy',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Selected'));const result=await importWorlds({...f,sources:[path.join(source,'level.dat'),source]});assert.equal(result.imported,1);assert.equal(result.skipped,1);assert.match(result.warnings[0],/more than once/);await clean(f);
  });
  await test('dump folders and common nested wrappers discover worlds',async()=>{
    const f=await fixture(),wrapper=path.join(f.sources,'Export','Downloaded worlds');await world(path.join(wrapper,'One'));await world(path.join(wrapper,'Two'));const before=await snapshot(f.sources);const result=await importWorlds({...f,sources:[f.sources]});assert.equal(result.imported,2);assert.deepEqual(await fs.readdir(f.savesDirectory),['One','Two']);assert.deepEqual(await snapshot(f.sources),before);await clean(f);
  });
  await test('root ZIP copies stored, deflated, empty and descriptor entries',async()=>{
    const f=await fixture(),file=path.join(f.sources,'Root World.zip');const bytes=zip([{name:'level.dat',body:level,method:0},{name:'region/r.0.0.mca',body:'region bytes',flags:0x808},{name:'region/',method:0},{name:'empty/',method:0},{name:'empty-file',method:0},{name:'data/map.dat',body:'map bytes',flags:0x808,signedDescriptor:false}]);await fs.writeFile(file,bytes);const result=await importWorlds({...f,sources:[file]});assert.deepEqual(result,{imported:1,skipped:0,warnings:[]});assert.deepEqual(await fs.readFile(path.join(f.savesDirectory,'Root World','level.dat')),level);assert.equal(await fs.readFile(path.join(f.savesDirectory,'Root World','data','map.dat'),'utf8'),'map bytes');assert.equal((await fs.stat(path.join(f.savesDirectory,'Root World','empty-file'))).size,0);assert.deepEqual(await fs.readFile(file),bytes);await clean(f);
  });
  await test('multiworld ZIP strips common wrappers and preserves archive bytes',async()=>{
    const f=await fixture(),file=path.join(f.sources,'Bundle.zip'),bytes=zip([{name:'Downloads/Saves/Alpha/level.dat',body:level},{name:'Downloads/Saves/Alpha/region/r.0.0.mca',body:'alpha'},{name:'Downloads/Saves/Beta/level.dat',body:level},{name:'readme.txt',body:'not a world'}]);await fs.writeFile(file,bytes);const result=await importWorlds({...f,sources:[file]});assert.equal(result.imported,2);assert.deepEqual(await fs.readdir(f.savesDirectory),['Alpha','Beta']);assert.deepEqual(await fs.readFile(file),bytes);await clean(f);
  });
  await test('concurrent imports serialize and reserve different names',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Concurrent'));const result=await Promise.all([importWorlds({...f,sources:[source]}),importWorlds({...f,sources:[source]})]);assert.equal(result.reduce((n,row)=>n+row.imported,0),2);assert.deepEqual(await fs.readdir(f.savesDirectory),['Concurrent','Concurrent (2)']);await clean(f);
  });
  for(const [name,unsafe] of [['parent traversal','../escaped'],['absolute path','/escaped'],['backslash traversal','..\\escaped'],['Windows drive','C:/escaped'],['alternate data stream','region/file:stream'],['reserved Windows name','CON.txt'],['trailing dot','region/name.'],['too-deep path',Array(33).fill('x').join('/')],['invalid Unicode decoding','bad\ufffd']])await rejectedZip(`rejects ${name}`, [{name:'level.dat',body:level},{name:unsafe,body:'unsafe'}]);
  for(const [name,rows] of [
    ['case-colliding files',[{name:'region/A.mca',body:'a'},{name:'region/a.mca',body:'b'}]],
    ['case-colliding implicit directories',[{name:'Region/a.mca',body:'a'},{name:'region/b.mca',body:'b'}]],
    ['file and directory conflicts',[{name:'region',body:'a'},{name:'region/b.mca',body:'b'}]],
    ['duplicate entry names',[{name:'same',body:'a'},{name:'same',body:'b'}]],
    ['ZIP symlinks',[{name:'linked',body:'../external',attributes:(0o120777<<16)>>>0}]],
    ['ZIP Windows reparse attributes',[{name:'linked',body:'x',attributes:0x400}]],
    ['encrypted ZIP entries',[{name:'encrypted',body:'x',flags:0x801}]],
    ['unsupported compression',[{name:'unsupported',body:'x',method:99}]],
    ['local-header name mismatch',[{name:'central-name',localName:'another-name',body:'x'}]],
    ['overlapping local entries',[{name:'overlap',body:'x',offset:0}]],
    ['invalid data descriptors',[{name:'descriptor',body:'x',flags:0x808,descriptorCRC:123}]],
    ['oversized entry metadata',[{name:'large',body:'x',size:WORLD_IMPORT_LIMITS.fileBytes+1}]],
    ['ZIP expansion bomb',[{name:'bomb',body:Buffer.alloc(1024*1024)}]],
    ['forged small expansion size',[{name:'forged',body:Buffer.alloc(1024*1024,42),size:8}]],
    ['corrupt checksums',[{name:'corrupt',body:'real content',crc:123}]],
  ])await rejectedZip(`rejects ${name}`,[{name:'level.dat',body:level},...rows]);
  await rejectedZip('rejects a missing world marker',[{name:'readme.txt',body:'not a world'}]);
  await rejectedZip('rejects an empty world marker',[{name:'level.dat',body:''}]);
  await rejectedZip('counts implied ZIP directories toward the file/folder limit',[{name:'level.dat',body:level},...Array.from({length:3300},(_,n)=>({name:[`branch-${n}`,...Array(30).fill('d'),'file'].join('/'),body:'x'}))]);
  await test('folder junctions and linked source ancestors are rejected',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Linked')),external=path.join(f.directory,'external');await fs.mkdir(external);await fs.writeFile(path.join(external,'keep.txt'),'external sentinel');await fs.symlink(external,path.join(source,'linked-directory'),process.platform==='win32'?'junction':'dir');const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.equal(await fs.readFile(path.join(external,'keep.txt'),'utf8'),'external sentinel');await fs.symlink(source,path.join(f.sources,'Ancestor'),process.platform==='win32'?'junction':'dir');const second=await importWorlds({...f,sources:[path.join(f.sources,'Ancestor','level.dat')]});assert.equal(second.imported,0);assert.equal(second.skipped,1);await clean(f);
  });
  await test('linked destination folders are rejected without changing their targets',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Safe')),external=path.join(f.directory,'external');await fs.mkdir(external);await fs.writeFile(path.join(external,'keep.txt'),'external sentinel');await fs.symlink(external,f.savesDirectory,process.platform==='win32'?'junction':'dir');await assert.rejects(importWorlds({...f,sources:[source]}),/symbolic links|junctions/);assert.deepEqual(await fs.readdir(external),['keep.txt']);
  });
  await test('destination and staging overlap are rejected before creating either directory',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Safe'));await assert.rejects(importWorlds({...f,sources:[source],stagingDirectory:path.join(f.savesDirectory,'staging')}),/separate folders/);await assert.rejects(fs.stat(f.savesDirectory),{code:'ENOENT'});
  });
  await test('source/destination overlap is rejected without creating nested output',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Safe')),nested=path.join(source,'nested-saves'),before=await snapshot(source);const result=await importWorlds({...f,sources:[source],savesDirectory:nested});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.deepEqual(await snapshot(source),before);await assert.rejects(fs.stat(nested),{code:'ENOENT'});
  });
  await test('imports never reuse a source already under the destination saves',async()=>{
    const f=await fixture(),source=await world(path.join(f.savesDirectory,'Existing')),before=await snapshot(f.savesDirectory);const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.deepEqual(await snapshot(f.savesDirectory),before);await clean(f);
  });
  await test('oversized folder files are rejected during read-only inspection',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Too Large')),file=path.join(source,'oversized.mca');await fs.writeFile(file,'');await fs.truncate(file,WORLD_IMPORT_LIMITS.fileBytes+1);const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.equal((await fs.stat(file)).size,WORLD_IMPORT_LIMITS.fileBytes+1);await clean(f);
  });
  await test('oversized level.dat is rejected as a world marker',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Too Large Marker')),file=path.join(source,'level.dat');await fs.truncate(file,WORLD_IMPORT_LIMITS.levelBytes+1);const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,0);assert.equal(result.skipped,1);await clean(f);
  });
  await test('cross-volume commits copy through an exclusive local stage and clean both stages',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Cross Volume')),before=await snapshot(source),original=fs.rename;let injected=0;
    fs.rename=async(from,to)=>{if(path.dirname(from)===f.stagingDirectory){injected++;throw Object.assign(new Error('fixture cross-volume rename'),{code:'EXDEV'});}return original(from,to);};
    try{const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,1);assert.equal(injected,1);assert.deepEqual(await snapshot(path.join(f.savesDirectory,'Cross Volume')),before);assert.deepEqual(await snapshot(source),before);await clean(f);}finally{fs.rename=original;}
  });
  await test('a failed commit preserves saves and removes its complete stage',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Commit Failure')),before=await snapshot(source),original=fs.rename;
    fs.rename=async(from,to)=>{if(path.dirname(from)===f.stagingDirectory)throw Object.assign(new Error('fixture commit denied'),{code:'EACCES'});return original(from,to);};
    try{const result=await importWorlds({...f,sources:[source]});assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.deepEqual(await snapshot(source),before);assert.deepEqual(await fs.readdir(f.savesDirectory),[]);await clean(f);}finally{fs.rename=original;}
  });
  await test('a source file changed between inspection and copying is rejected',async()=>{
    const f=await fixture(),source=await world(path.join(f.sources,'Changing')),file=path.join(source,'region','r.0.0.mca'),original=fs.open;let injected=false;
    fs.open=async(name,...args)=>{const handle=await original(name,...args);if(name===file&&args[0]==='r'&&!injected){injected=true;await fs.appendFile(file,' changed externally');}return handle;};
    try{const result=await importWorlds({...f,sources:[source]});assert.equal(injected,true);assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.match(result.warnings[0],/changed/);assert.equal(await fs.readFile(file,'utf8'),'isolated region fixture changed externally');await clean(f);}finally{fs.open=original;}
  });
  await test('batch input limits reject before touching destinations',async()=>{
    const f=await fixture();await assert.rejects(importWorlds({...f,sources:Array(WORLD_IMPORT_LIMITS.sources+1).fill(f.sources)}),/between one and 100/);await assert.rejects(importWorlds({...f,sources:[]}),/between one and 100/);await assert.rejects(fs.stat(f.savesDirectory),{code:'ENOENT'});
  });
  process.stdout.write(`World import safety fixtures: ${passed} passed. All fixtures were isolated under ${root}.\n`);
}finally{
  const absolute=await fs.realpath(root),fixtureParent=await fs.realpath(project);
  assert.equal(path.dirname(absolute).toLowerCase(),fixtureParent.toLowerCase());assert.match(path.basename(absolute),/^\.raichi-world-import-fixtures-/);
  await fs.rm(absolute,{recursive:true,force:true});
}
