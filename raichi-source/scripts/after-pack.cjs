module.exports = async context => {
  const fs = require('node:fs');
  const path = require('node:path');
  const sourceConfigPath = path.join(context.packager.projectDir, 'service-config.json');
  const packagedConfigPath = path.join(context.appOutDir, 'resources', 'service-config.json');
  // Release configuration is an explicit source input. Never read the builder's
  // personal AppData settings or silently inject an origin from that machine.
  JSON.parse(fs.readFileSync(sourceConfigPath, 'utf8'));
  fs.copyFileSync(sourceConfigPath, packagedConfigPath);
  const { verifyPackage } = await import('./verify-package.mjs');
  const report = verifyPackage(context.appOutDir, context.packager.projectDir);
  require('node:fs').writeFileSync(require('node:path').join(context.packager.projectDir, 'docs/PACKAGE_INTEGRITY.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`Raichi package verified: ${report.archiveFilesVerified} checksummed files; ${report.bundledClientCount} in-game client build(s) checksum-verified.`);
};
