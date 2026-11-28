const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const conceptDir = process.env.RAICHI_CONCEPT_DIR;
if (!conceptDir) throw new Error('RAICHI_CONCEPT_DIR is required');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1600,
    height: 1000,
    show: false,
    webPreferences: { offscreen: true, backgroundThrottling: false }
  });
  await win.loadFile(path.join(conceptDir, 'Raichi-HUD-Studio-Reference-Informed-Concept.html'));
  await new Promise(resolve => setTimeout(resolve, 500));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1600, height: 1000 });
  fs.writeFileSync(path.join(conceptDir, 'Raichi-HUD-Studio-Reference-Informed-Concept.png'), image.toPNG());
  await app.quit();
});
