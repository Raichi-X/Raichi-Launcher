/** Read-only, local source export scanner. Reports locations, never credential values. */
import {readdir,readFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ignored=new Set(['node_modules','dist','dist-electron','build','.gradle','.git','outputs','release','win-unpacked','.loom-cache']);
const textExt=new Set(['.ts','.tsx','.js','.mjs','.cjs','.json','.md','.txt','.java','.gradle','.properties','.fsh','.mcmeta','.css','.html','.sql','.toml','.ps1','.py','.nsh','.yml','.yaml','.svg','.bat','.sh']);
const forbiddenExt=new Set(['.exe','.dll','.jar','.class','.gguf','.zip','.7z','.pfx','.p12','.pem','.key','.jks','.keystore','.bin']);
const findings=[],counts={files:0,text:0,bytes:0};
const patterns=[
 ['credential-shaped string',/\b(?:gh[pousr]_[A-Za-z0-9]{28,}|github_pat_[A-Za-z0-9_]{35,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{28,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{20,})\b/g],
 ['private key block',/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----\s*\r?\n[A-Za-z0-9+/=]{32,}/g],
 ['URL with embedded credentials',/https?:\/\/[^\s/'"@]+:[^\s/'"@]+@[^\s/'"@]+/g],
 ['local user path',/\b[A-Z]:[\\/]+Users[\\/]+(?!Public\b|USER\b|Example\b|Test\b|Fixture\b)[\p{L}\p{N}._-]+[\\/]+(?:AppData|Documents|Desktop|Downloads)/giu],
 ['non-example consumer email',/\b[A-Za-z0-9._%+-]+@(?:gmail|hotmail|outlook|yahoo)\.com\b/gi],
 ['potential literal credential',/["']?(?:api[_-]?key|client[_-]?secret|password|access[_-]?token|refresh[_-]?token|secret[_-]?key)["']?\s*[:=]\s*["']([A-Za-z0-9+/_=.-]{24,})["']/gi],
];
async function walk(folder){for(const e of await readdir(folder,{withFileTypes:true})){
 const file=path.join(folder,e.name),rel=path.relative(root,file).replaceAll('\\','/');
 if(e.isSymbolicLink()){if(!ignored.has(e.name))findings.push({file:rel,kind:'symbolic link'});continue;}
 if(e.isDirectory()){
   if(ignored.has(e.name)||rel==='verification'&&e.name!=='verification'||/^verification\/(?!capture-mod(?:\/|$))/.test(rel)||/^checks\//.test(rel)||/^raichi-source\/\..*-check-/.test(rel))continue;
   await walk(file);continue;
 }
 if(!e.isFile()||rel==='raichi-source/public/skinviewer/skinview3d.bundle.js'||/^verification\/(?!capture-mod\/|\.gitkeep)/.test(rel)||/^checks\//.test(rel)||/^raichi-source\/docs\/.+\.json$/.test(rel))continue;
 const stat=await lstat(file);counts.files++;counts.bytes+=stat.size;
 if(forbiddenExt.has(path.extname(e.name).toLowerCase()))findings.push({file:rel,kind:'unwanted binary or private key extension'});
 if(!textExt.has(path.extname(e.name).toLowerCase())&&!['LICENSE','NOTICE','.gitignore','gradlew'].includes(e.name))continue;
 counts.text++;const source=await readFile(file,'utf8');
 if(rel==='scripts/audit-source.mjs')continue;
 for(const [kind,pattern] of patterns){pattern.lastIndex=0;for(const match of source.matchAll(pattern)){
   // Specific synthetic negative tests intentionally contain an invalid example
   // credential URL. No actual password is embedded in the public fixture.
   if(kind==='URL with embedded credentials'&&(/^https?:\/\/user:password@example\.com(?:\/|$)/.test(match[0])&&rel.endsWith('check-profile-archives-v69.mjs')||/^https:\/\/fixture:invalid@(?:edge\.forgecdn\.net|radio\.example\.org)(?:\/|$)/.test(match[0])&&/check-(?:curseforge|music)\.mjs$/.test(rel)))continue;
   findings.push({file:rel,kind,line:source.slice(0,match.index).split('\n').length});
 }}
}}
await walk(root);
console.log(JSON.stringify({status:findings.length?'REVIEW':'PASS',...counts,findings},null,2));
if(findings.length)process.exitCode=1;
