import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
const tests=[
  'check-preload-contract.mjs','check-loader-version-compatibility.mjs','check-modrinth-release-list.mjs',
  'check-profile-settings-copy.mjs','check-profile-handoff.mjs','check-performance-advice.mjs',
  'check-applied-skin-store.mjs','check-curseforge.mjs','check-content-transfer.mjs',
  'check-vanilla-launch-review.mjs','check-service-config.mjs','check-launcher-lifecycle.mjs',
  'check-client-feature-parity.mjs','check-native-sync.mjs','check-native-batch-plan.mjs',
  'check-client-replacement-policy.mjs',
];
mkdirSync('../verification',{recursive:true});mkdirSync('../checks',{recursive:true});
let failed=0;
for(const test of tests){
  const result=spawnSync(process.execPath,[path.join('scripts',test)],{stdio:'pipe',encoding:'utf8',windowsHide:true,timeout:180000,maxBuffer:16*1024*1024});
  const status=result.status===0?'PASS':'FAIL';console.log(`${status} ${test}`);
  if(status==='FAIL'){failed++;process.stderr.write(result.stderr??'');if(result.error)console.error(result.error.message);}
}
console.log(`${tests.length-failed}/${tests.length} test programs passed.`);
if(failed)process.exitCode=1;
