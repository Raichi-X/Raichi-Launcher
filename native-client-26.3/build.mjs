/** Compatibility entry point for the original exact 26.3 build command. */
import assert from 'node:assert/strict';
import path from 'node:path';
import {promises as fs} from 'node:fs';
import {spawn} from 'node:child_process';

const [jdk,minecraft,libraries,loader,output,...flags]=process.argv.slice(2);
assert.ok([jdk,minecraft,libraries,loader,output].every(value=>value&&path.isAbsolute(value)));
assert.ok(flags.every(flag=>flag==='--verification'));
const cache=path.dirname(libraries);
assert.equal(path.basename(libraries),'libraries');
assert.equal(await fs.realpath(minecraft),await fs.realpath(path.join(cache,'versions/26.3/26.3.jar')));
const loaderVersion=path.basename(loader).match(/^fabric-loader-(\d+\.\d+\.\d+)\.jar$/)?.[1];
assert.ok(loaderVersion,'Expected a versioned Fabric Loader JAR');
assert.ok((await fs.stat(loader)).isFile());
// Both build entry points now use the same exact-artifact and skin contract.
const child=spawn(process.execPath,[path.join(import.meta.dirname,'build-family.mjs'),'26.3',jdk,cache,output,'0.166.2+26.3',loaderVersion,...flags],{stdio:'inherit',windowsHide:true});
await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error(`Shared native builder exited ${code}`)));});
