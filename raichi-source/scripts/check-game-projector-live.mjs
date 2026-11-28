import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { build } from 'esbuild';

const [java, cache, previousFixture, mode, externalMods] = process.argv.slice(2);
if (process.platform !== 'win32' || !java || !cache || !path.isAbsolute(java) || !path.isAbsolute(cache)) {
  throw Error('On Windows, pass absolute paths to Java 8 and the verified Minecraft game cache.');
}
if (mode && !['legacy-client','profile-controls'].includes(mode)) throw Error('Choose legacy-client or profile-controls test mode.');
const constrained=process.env.RAICHI_CONSTRAINED_LIVE_CHECK==='1';
if (externalMods && (mode !== 'legacy-client' || !path.isAbsolute(externalMods) || await fs.realpath(externalMods) !== externalMods)) {
  throw Error('Pass an absolute, real mods directory only with legacy-client test mode.');
}

const verification = path.resolve(process.env.RAICHI_VERIFY_ROOT || '../verification');
await fs.mkdir(verification, { recursive: true });
const fixture = previousFixture ? path.resolve(previousFixture) : await fs.mkdtemp(path.join(verification, 'game-projector-live-'));
if (path.dirname(fixture) !== verification || !/^game-projector-live-[a-z0-9]{6}$/i.test(path.basename(fixture))) {
  throw Error('An existing fixture must be a disposable Game Projector test folder in verification.');
}
if (await fs.realpath(fixture) !== fixture) throw Error('The test fixture must be a real directory without links.');
const backend = path.join(fixture, 'projector-check.cjs');
const result = path.join(fixture, `result-${Date.now()}.json`);
const electron = createRequire(import.meta.url)('electron');

await build({
  stdin: {
    contents: `
      import assert from 'node:assert/strict';
      import { execFile } from 'node:child_process';
      import { createHash } from 'node:crypto';
      import { promises as fs } from 'node:fs';
      import path from 'node:path';
      import { promisify } from 'node:util';
      import { app, BrowserWindow, protocol, screen } from 'electron';
      import { GameProjector } from './electron/game-projector';
      import { minecraftWindowBounds } from './electron/game-projector-source';
      import { LaunchService, defaultLaunchSettings } from './electron/game/launch';
      import { CatalogService } from './electron/catalog';
      import { Repository } from './electron/repository';
      (${runLiveCheck.toString()})(${JSON.stringify({ java, cache, fixture, result, mode, externalMods, constrained })}).catch(error => {
        console.error(error);
        app.exit(1);
      });
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
  outfile: backend,
});
await fs.writeFile(path.join(fixture, 'package.json'), JSON.stringify({
  name: 'raichi-projector-check', version: '1.0.0', main: path.basename(backend),
}));

let executionError;
try {
  await promisify(execFile)(electron, [fixture, '--enable-logging=stderr'], { timeout: 260_000 });
} catch (error) {
  executionError = error;
}

const report = await fs.readFile(result, 'utf8').then(JSON.parse, () => ({
  status: 'FAIL',
  error: executionError?.stderr?.trim() || executionError?.message || 'Electron did not return a verification result.',
}));
const reportName = mode === 'legacy-client'
  ? externalMods ? 'raichi-client-1.16.1-with-mods-live.json' : 'raichi-client-1.16.1-live.json'
  : mode==='profile-controls'?'profile-controls-1.16.1-live.json':'game-projector-live.json';
if (report.log) {
  const savedLog = path.join(verification, reportName.replace(/\.json$/, '.log'));
  await fs.copyFile(report.log, savedLog);
  report.log = savedLog;
}
await fs.writeFile(path.join(verification, reportName), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.status !== 'PASS' || executionError) process.exitCode = 1;

async function runLiveCheck({ java, cache, fixture, result, mode, externalMods, constrained }) {
  const playerName = 'ProjectorTest';
  const gameIsDone = row => ['failed', 'exited', 'canceled'].includes(row?.state);
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(predicate, description, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const value = await predicate();
      if (value) return value;
      await delay(250);
    }
    throw Error(description);
  }

  const userData = await fs.mkdtemp(path.join(fixture, 'electron-data-'));
  app.setPath('userData', userData);
  protocol.registerSchemesAsPrivileged([
    { scheme: 'raichi', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  ]);
  app.on('window-all-closed', () => {});
  const captureDecisions = [];
  app.on('session-created', media => {
    const setDisplayHandler = media.setDisplayMediaRequestHandler.bind(media);
    media.setDisplayMediaRequestHandler = (handler, options) => setDisplayHandler(handler && ((request, callback) => {
      const attempt = { userGesture: request.userGesture, videoRequested: request.videoRequested, audioRequested: request.audioRequested };
      captureDecisions.push({ kind: 'capture', ...attempt });
      handler(request, result => {
        captureDecisions.push({ kind: 'source', supplied: Boolean(result?.video) });
        callback(result);
      });
    }), options);
    const setPermissionHandler = media.setPermissionRequestHandler.bind(media);
    media.setPermissionRequestHandler = handler => setPermissionHandler(handler && ((contents, permission, callback, details) => {
      handler(contents, permission, allowed => {
        const { mediaTypes, requestingUrl, isMainFrame } = details;
        captureDecisions.push({ kind: 'permission request', permission, allowed, mediaTypes, requestingUrl, isMainFrame });
        callback(allowed);
      }, details);
    }));
    const setPermissionCheck = media.setPermissionCheckHandler.bind(media);
    media.setPermissionCheckHandler = handler => setPermissionCheck(handler && ((contents, permission, origin, details) => {
      const allowed = handler(contents, permission, origin, details);
      captureDecisions.push({ kind: 'permission check', permission, allowed });
      return allowed;
    }));
  });
  await app.whenReady();

  const repository = new Repository(path.join(fixture, 'workspace'), path.join(fixture, 'local'), path.join(fixture, 'roaming'), () => {});
  let launcher, projector, session;
  let report;
  let projectorStatus;
  let modsReport;
  const state = () => launcher?.list().find(row => row.id === session?.id);
  const displayCount = screen.getAllDisplays().length;
  const legacyClient = mode === 'legacy-client';
  const verifyControls = mode === 'profile-controls';

  async function observeWindow(action = '') {
    const pid = state()?.pid;
    if (!Number.isSafeInteger(pid) || pid <= 0) return '';
    const command = `$p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if($p -and $p.ProcessName -in 'java','javaw' -and $p.MainWindowHandle -ne 0 -and $p.MainWindowTitle -like 'Minecraft*'){ Write-Output $p.MainWindowTitle; ${action} }`;
    try {
      const { stdout } = await promisify(execFile)('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true, timeout: 15_000 });
      return stdout.trim();
    } catch (error) {
      if (error.killed && !action) return '';
      throw error;
    }
  }

  async function sendGameKeys(messages) {
    const send = messages.map(([key, scan, released]) => {
      const flags = released ? `0xC0${scan}0001` : `0x00${scan}0001`;
      return `if(![Test.RaichiProjectorTestInput]::PostMessage($p.MainWindowHandle,${released ? '0x101' : '0x100'},[IntPtr]${key},[IntPtr]${flags})){ exit 4 }; Start-Sleep -Milliseconds 100;`;
    }).join(' ');
    const action = `Add-Type -Name RaichiProjectorTestInput -Namespace Test -MemberDefinition '[DllImport("user32.dll", SetLastError=true)] public static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);'; ${send}`;
    assert.match(await observeWindow(action), /1\.16\.1/);
  }

  try {
    await repository.initialize();
    const setup={name:'Projector fixture',version:'1.16.1',loader:'fabric',shared:false,playerName};
    let inherit;
    if(verifyControls){
      const source=await repository.create({...setup,name:'Controls source',version:'1.21.11',controls:'independent'});
      await fs.writeFile(path.join(source.gameDirectory,'options.txt'),'version:4671\nkey_key.forward:key.keyboard.i\nkey_key.use:key.mouse.4\n',{flag:'wx'});
      inherit={profileId:source.id,kind:'controls'};
    }
    const profile = await repository.create({...setup,...(legacyClient?{name:'Raichi legacy client fixture'}:{}),...(inherit?{inherit}:{settings:false})});
    const optionsFile=path.join(profile.gameDirectory,'options.txt');
    if(!verifyControls)await fs.writeFile(optionsFile, 'pauseOnLostFocus:false\n', { flag: 'wx' });
    if (externalMods) {
      const destination = path.join(profile.gameDirectory, 'mods');
      await fs.mkdir(destination, { recursive: true });
      const checksums = new Set();
      const duplicateAliases = [];
      for (const file of await fs.readdir(externalMods, { withFileTypes: true })) {
        if (!file.isFile() || !/\.jar$/i.test(file.name) || /^raichi-client/i.test(file.name)) continue;
        const bytes = await fs.readFile(path.join(externalMods, file.name));
        const checksum = createHash('sha256').update(bytes).digest('hex');
        if (checksums.has(checksum)) {
          duplicateAliases.push(file.name);
          continue;
        }
        checksums.add(checksum);
        await fs.writeFile(path.join(destination, file.name), bytes, { flag: 'wx' });
      }
      modsReport = { copied: checksums.size, duplicateAliases };
    }
    const catalog = new CatalogService(repository.directory, fetch);
    launcher = new LaunchService(repository, catalog, fetch, () => projector?.gameChanged(), path.resolve('resources/client'));
    projector = new GameProjector(() => launcher.list(), path.resolve('public'));
    launcher.installer.files.reuseRoots.push(cache);
    await assert.rejects(projector.open(profile.id), /Start Minecraft for this profile/);
    await launcher.setClientEnabled(profile.id, legacyClient);
    await launcher.settings(profile.id, {
      ...defaultLaunchSettings, playerName, javaPath: java, memoryMb: constrained?768:1536, minMemoryMb: constrained?256:512, width: 900, height: 550,
      ...(constrained?{jvmArguments:['-Djava.util.concurrent.ForkJoinPool.common.parallelism=2','-XX:+UseSerialGC','-XX:CICompilerCount=2']}:{}),
    }, false);
    session = await launcher.start({ profileId: profile.id, mode: 'local', playerName });
    const title = await waitFor(() => {
      const row = state();
      if (gameIsDone(row)) throw Error(row.error || 'Minecraft stopped before its window appeared.');
      return row?.state === 'running' && /Building game textures and audio|Minecraft is ready/.test(row.stage) && observeWindow();
    }, 'Minecraft 1.16.1 did not reach its game window.', 170_000);
    assert.match(title, /1\.16\.1/);
    if(verifyControls){
      await waitFor(async()=>{
        const log=await fs.readFile(session.log,'utf8');
        return log.includes('mob_effects.png-atlas');
      },'Minecraft did not reach the title screen.',30_000);
      await delay(1500);
      const clickMenu=async (x,y)=>{
        const action=`Add-Type -Name RaichiFixtureMouse -Namespace Test -MemberDefinition '[DllImport("user32.dll", SetLastError=true)] public static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);'; $where=[IntPtr]${(y<<16)|x}; foreach($message in 0x200,0x201,0x202){ if(![Test.RaichiFixtureMouse]::PostMessage($p.MainWindowHandle,$message,[IntPtr]$(if($message -eq 0x201){1}else{0}),$where)){exit 4}; Start-Sleep -Milliseconds 120 }`;
        assert.match(await observeWindow(action),/1\.16\.1/);
      };
      // On the 900 × 550 fixture window, open title Options and close it
      // with Escape. That screen writes the loaded bindings back to disk.
      await clickMenu(344,418);
      await sendGameKeys([['0x1B','01',false],['0x1B','01',true]]);
      const settings=await waitFor(async()=>{
        const text=await fs.readFile(optionsFile,'utf8');
        return text.includes('key_key.attack:')&&text;
      },'Minecraft did not save the loaded settings after closing Options.',10000);
      assert.ok(await observeWindow('[void]$p.CloseMainWindow();'));
      const ended=await waitFor(()=>gameIsDone(state())&&state(),'Minecraft did not exit.',35_000);
      assert.equal(ended.state,'exited');
      assert.match(settings,/^version:2567\r?$/m);
      assert.match(settings,/^key_key\.forward:key\.keyboard\.i\r?$/m);
      assert.match(settings,/^key_key\.use:key\.mouse\.4\r?$/m);
      report={status:'PASS',version:'1.16.1',sourceVersion:'1.21.11',loader:'fabric',forward:'I',use:'Mouse button 4',log:session.log};
      return;
    }
    if (legacyClient) {
      const build = launcher.client.buildFor(profile);
      assert.ok(build, 'The legacy client must be registered for the exact game version and loader.');
      assert.equal(await launcher.client.enabled(profile), true);
      const logContains = (pattern, description) => waitFor(async () => {
        const row = state();
        if (gameIsDone(row)) throw Error(row.error || 'Minecraft stopped before the legacy client verification finished.');
        const log = await fs.readFile(session.log, 'utf8');
        return pattern.test(log) && log;
      }, description, 20_000);
      const stagedLog = await logContains(/Raichi Client 1\.16\.1 legacy adapter loaded/, 'The legacy adapter did not report initializing.');
      assert.ok(stagedLog.includes(build.clientVersion), 'The launch log names the expected bundled client build.');
      await fs.access(path.join(profile.gameDirectory, 'mods', build.filename));
      await logContains(/mob_effects\.png-atlas/, 'Minecraft did not finish building its title-screen textures.');
      await delay(1500);

      await sendGameKeys([['0x78', '43', false], ['0x78', '43', true]]);
      await logContains(/Raichi Client settings opened/, 'F9 did not open Raichi Client settings.');
      await sendGameKeys([['0x1B', '01', false], ['0x1B', '01', true]]);
      await delay(500);
      await sendGameKeys([['0x10', '36', false], ['0x10', '36', true]]);
      await logContains(/Raichi Client settings opened[\s\S]*Raichi Client settings opened/, 'Right Shift did not reopen Raichi Client settings.');

      assert.ok(await observeWindow('[void]$p.CloseMainWindow();'), 'Only the disposable Minecraft window received the close request.');
      const ended = await waitFor(() => gameIsDone(state()) && state(), 'Minecraft did not exit.', 25_000);
      assert.equal(ended.state, 'exited');
      report = { status: 'PASS', version: '1.16.1', loader: 'fabric', title, clientVersion: build.clientVersion, stagedFile: build.filename, settings: ['F9', 'Right Shift'], mods: modsReport, log: session.log };
      return;
    }

    await assert.rejects(projector.open('another-instance'), /Start Minecraft for this profile/);

    const gameBounds=await minecraftWindowBounds(state().pid);
    assert.ok(gameBounds?.width>0&&gameBounds?.height>0,'Windows returned the actual game bounds.');
    const gameDisplay=screen.getDisplayMatching(screen.screenToDipRect(null,gameBounds)).id;
    await projector.open(profile.id);
    const window = await waitFor(() => BrowserWindow.getAllWindows().find(candidate =>
      candidate.webContents.getURL() === 'raichi://app/raichi-projector.html#'+encodeURIComponent(profile.id)),
    'The production projector window did not open.', 5000).catch(error => {
      const windows = BrowserWindow.getAllWindows().map(candidate => ({
        url: candidate.webContents.getURL(), visible: candidate.isVisible(), minimized: candidate.isMinimized(),
      }));
      throw Error(`${error.message} ${JSON.stringify({ windows, gameState: state()?.state, gameStage: state()?.stage })}`);
    });
    const projectorDisplay = screen.getDisplayMatching(window.getBounds()).id;
    assert.equal(projectorDisplay===gameDisplay,displayCount===1,'The projector selects another display when available.');
    const windowVisible = window.isVisible();
    await window.webContents.executeJavaScript(`(() => {
      const devices = navigator.mediaDevices;
      const getDisplayMedia = devices.getDisplayMedia.bind(devices);
      devices.getDisplayMedia = async options => {
        try {
          return await getDisplayMedia(options);
        } catch (error) {
          document.documentElement.dataset.captureError = error.name + ': ' + error.message;
          throw error;
        }
      };
    })()`);
    const readCapture = () => window.webContents.executeJavaScript(`(() => {
      const video = document.getElementById('projector-video');
      const status = document.getElementById('capture-status');
      return {
        state: status.dataset.state,
        message: status.textContent,
        visibility: document.visibilityState,
        error: document.documentElement.dataset.captureError,
        width: video.videoWidth,
        height: video.videoHeight,
        frames: video.getVideoPlaybackQuality().totalVideoFrames,
        videoTracks: video.srcObject?.getVideoTracks().length ?? 0,
        audioTracks: video.srcObject?.getAudioTracks().length ?? 0,
      };
    })()`);
    const toggleCapture = () => window.webContents.executeJavaScript("document.getElementById('toggle-mirror').click()", true);
    const waitForCapture = () => waitFor(async () => {
      const capture = await readCapture();
      projectorStatus = { ...capture, windowVisible };
      if (capture.state === 'error') throw Error(capture.error || capture.message);
      return capture.state === 'live' && capture.width > 0 && capture.height > 0 && capture.frames > 1 && capture;
    }, 'No live video frames reached the projector.', 30_000);

    await toggleCapture();
    const captured = await waitForCapture();
    assert.equal(captured.videoTracks, 1);
    assert.equal(captured.audioTracks, 0);
    const framing = await window.webContents.executeJavaScript(`(() => {
      const byId = id => document.getElementById(id);
      byId('mode-focus').click();
      const focus = byId('zoom').value;
      byId('zoom').value = '325';
      byId('zoom').dispatchEvent(new Event('input'));
      byId('horizontal').value = '65';
      byId('horizontal').dispatchEvent(new Event('input'));
      byId('mode-fit').click();
      const fit = byId('zoom').value;
      byId('mode-custom').click();
      return { focus, fit, custom: byId('zoom').value, horizontal: byId('horizontal').value,
        metric: byId('capture-metrics').textContent, active: byId('mode-custom').getAttribute('aria-pressed') };
    })()`);
    assert.equal(framing.focus, '400');
    assert.equal(framing.fit, '100');
    assert.equal(framing.custom, '325');
    assert.equal(framing.horizontal, '65');
    assert.equal(framing.active, 'true');
    const telemetry=await waitFor(async()=>{const value=await window.webContents.executeJavaScript("document.getElementById('capture-metrics').textContent");return value.includes('Capture')&&value.includes('FPS')&&value;},'Capture telemetry never updated.',8000);
    const toggleFullscreen = () => window.webContents.executeJavaScript("document.getElementById('toggle-fullscreen').click()", true);
    const isFullscreen = () => window.webContents.executeJavaScript("document.fullscreenElement?.id === 'stage'");
    await toggleFullscreen();
    await waitFor(isFullscreen, 'The projector stage did not enter fullscreen.', 10_000);
    await toggleFullscreen();
    await waitFor(async () => !await isFullscreen(), 'The projector stage did not leave fullscreen.', 10_000);
    await toggleCapture();
    const stopped = await readCapture();
    assert.equal(stopped.state, 'idle');
    assert.equal(stopped.videoTracks, 0);
    await window.webContents.executeJavaScript(`(()=>{const field=document.getElementById('frame-rate');field.value='15';field.dispatchEvent(new Event('change'));})()`);
    await toggleCapture();
    await waitForCapture();
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('frame-rate').disabled"),true);
    await toggleCapture();
    window.close();
    await waitFor(()=>window.isDestroyed(),'Projector failed to close.',5000);
    await projector.open(profile.id);
    const reopened=await waitFor(()=>BrowserWindow.getAllWindows().find(candidate=>candidate.webContents.getURL()==='raichi://app/raichi-projector.html#'+encodeURIComponent(profile.id)),'Projector failed to reopen.',5000);
    const restored=await reopened.webContents.executeJavaScript(`(()=>({zoom:document.getElementById('zoom').value,horizontal:document.getElementById('horizontal').value,rate:document.getElementById('frame-rate').value}))()`);
    assert.deepEqual(restored,{zoom:'325',horizontal:'65',rate:'15'});

    assert.ok(await observeWindow('[void]$p.CloseMainWindow();'), 'Only the disposable Minecraft window received the close request.');
    const ended = await waitFor(() => gameIsDone(state()) && state(), 'Minecraft did not exit.', 25_000);
    assert.equal(ended.state, 'exited');
    assert.ok(reopened.isDestroyed(), 'The projector closed with the associated game.');

    report = { status: 'PASS', version: '1.16.1', loader: 'fabric', title, displayCount, gameDisplay, gameBounds, projectorDisplay, windowVisible, captured, framing, telemetry, restored, fullscreen: 'entered and exited', captureDecisions, log: session.log };
  } catch (error) {
    report = { status: 'FAIL', error: error.message, displayCount, projectorStatus, captureDecisions, mods: modsReport, log: session?.log };
  } finally {
    projector?.close();
    if (session && !gameIsDone(state())) await launcher.cancel(session.id).catch(() => {});
    launcher?.close();
    repository.close();
    await fs.writeFile(result, JSON.stringify(report, null, 2));
    app.exit(report.status === 'PASS' ? 0 : 1);
  }
}
