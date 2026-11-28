import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import path from 'node:path';
const [task,...args]=process.argv.slice(2);if(!['capture-actual-version-window.cjs','inspect-neoforge-official.cjs','prepare-actual-version-case-electron.mjs','prepare-actual-version-case-electron.cjs'].includes(task))throw Error('Choose an owned version verification tool');
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(createRequire(import.meta.url)('electron'),[path.resolve('scripts',task),...args],{env,windowsHide:true,stdio:'inherit'});child.once('error',error=>{console.error(error);process.exitCode=1;});child.once('exit',code=>{process.exitCode=code??1;});
