'use strict';

const byId = (id) => document.getElementById(id);
const stage = byId('stage');
const video = byId('projector-video');
const empty = byId('empty');
const status = byId('capture-status');
const mirrorButton = byId('toggle-mirror');
const fullscreenButton = byId('toggle-fullscreen');
const zoom = byId('zoom');
const horizontal = byId('horizontal');
const vertical = byId('vertical');
const frameRate = byId('frame-rate');
const metrics = byId('capture-metrics');
const metricsButton = byId('toggle-metrics');
const settingsKey = 'raichi-projector-v1-' + location.hash.slice(1);
let preferences = { mode: 'fit', frameRate: 30, metrics: true, custom: { zoom: 150, horizontal: 50, vertical: 50 } };

try {
  const saved = JSON.parse(localStorage.getItem(settingsKey));
  const validNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  if (saved && ['fit', 'focus', 'custom'].includes(saved.mode) && [15, 30, 60].includes(saved.frameRate) &&
      typeof saved.metrics === 'boolean' && validNumber(saved.custom?.zoom, 100, 800) &&
      validNumber(saved.custom?.horizontal, 0, 100) && validNumber(saved.custom?.vertical, 0, 100)) preferences = saved;
} catch { /* A damaged or unavailable local preference keeps the default framing. */ }

function savePreferences() {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(preferences));
    byId('settings-warning').hidden = true;
  } catch {
    byId('settings-warning').textContent = 'Framing could not be saved. Check available disk space.';
    byId('settings-warning').hidden = false;
  }
}

let stream;
let requestPending = false;
let closing = false;
let frameCallback;
let statsAt = 0;
let statsFrames = 0;

function updateMetrics(now) {
  if (!stream) return;
  const frames = video.getVideoPlaybackQuality().totalVideoFrames;
  const elapsed = now - statsAt;
  if (elapsed >= 1000) {
    const fps = Math.max(0, (frames - statsFrames) * 1000 / elapsed);
    metrics.textContent = `${video.videoWidth} × ${video.videoHeight} · Capture ${fps.toFixed(1)} FPS · ${fps > 0 ? (1000 / fps).toFixed(1) : '—'} ms · Display ${Math.round(devicePixelRatio * 100)}%`;
    statsAt = now;
    statsFrames = frames;
  }
  frameCallback = video.requestVideoFrameCallback(updateMetrics);
}

function show(state, message) {
  status.dataset.state = state;
  status.textContent = message;
  mirrorButton.disabled = requestPending;
  mirrorButton.textContent = requestPending ? 'Connecting…' : stream ? 'Stop mirroring' : 'Start mirroring';
  frameRate.disabled = requestPending || Boolean(stream);
}

function stop() {
  const previousStream = stream;
  stream = undefined;
  if (frameCallback !== undefined) video.cancelVideoFrameCallback(frameCallback);
  frameCallback = undefined;
  metrics.textContent = 'Capture idle';
  video.srcObject = null;
  video.hidden = true;
  empty.hidden = false;
  for (const track of previousStream?.getTracks() ?? []) {
    track.stop();
  }
}

mirrorButton.addEventListener('click', async () => {
  if (requestPending || closing) return;
  if (stream) {
    stop();
    show('idle', 'Mirroring stopped.');
    return;
  }

  requestPending = true;
  show('connecting', 'Connecting to the Minecraft window…');
  try {
    const capture = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { max: preferences.frameRate } },
      audio: false,
    });
    if (closing) {
      for (const track of capture.getTracks()) track.stop();
      return;
    }
    stream = capture;
    const track = capture.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') throw new Error('Capture ended');

    track.addEventListener('ended', () => {
      if (stream !== capture) return;
      stop();
      requestPending = false;
      show('idle', 'Capture ended. Start mirroring to reconnect.');
    }, { once: true });
    track.addEventListener('mute', () => {
      if (stream === capture) show('connecting', 'Waiting for the Minecraft window…');
    });
    track.addEventListener('unmute', () => {
      if (stream === capture) show('live', 'Mirroring Minecraft');
    });
    video.hidden = false;
    empty.hidden = true;
    video.srcObject = capture;
    await video.play();
    if (stream === capture) {
      requestPending = false;
      statsAt = performance.now();
      statsFrames = video.getVideoPlaybackQuality().totalVideoFrames;
      frameCallback = video.requestVideoFrameCallback(updateMetrics);
      if (track.muted) show('connecting', 'Waiting for the Minecraft window…');
      else show('live', 'Mirroring Minecraft');
    }
  } catch {
    if (closing) return;
    if (!requestPending) return;
    stop();
    requestPending = false;
    show('error', 'Could not mirror Minecraft. Restore its window, exit Minecraft fullscreen with F11, then try again.');
  }
});

function updateFraming() {
  const scale = Number(zoom.value);
  stage.style.setProperty('--zoom', scale / 100);
  stage.style.setProperty('--horizontal', horizontal.value + '%');
  stage.style.setProperty('--vertical', vertical.value + '%');
  byId('zoom-value').value = scale + '%';
  horizontal.disabled = scale === 100;
  vertical.disabled = scale === 100;
}

function chooseMode(mode, save = true) {
  preferences.mode = mode;
  const framing = mode === 'fit' ? { zoom: 100, horizontal: 50, vertical: 50 } :
    mode === 'focus' ? { zoom: 400, horizontal: 50, vertical: 50 } : preferences.custom;
  for (const [name, value] of Object.entries(framing)) byId(name).value = value;
  for (const option of ['fit', 'focus', 'custom']) byId('mode-' + option).setAttribute('aria-pressed', String(option === mode));
  updateFraming();
  if (save) savePreferences();
}

for (const mode of ['fit', 'focus', 'custom']) byId('mode-' + mode).addEventListener('click', () => chooseMode(mode));
frameRate.value = preferences.frameRate;
frameRate.addEventListener('change', () => {
  preferences.frameRate = Number(frameRate.value);
  savePreferences();
});
function updateMetricsVisibility() {
  metrics.hidden = !preferences.metrics;
  metricsButton.setAttribute('aria-pressed', String(preferences.metrics));
}
metricsButton.addEventListener('click', () => {
  preferences.metrics = !preferences.metrics;
  updateMetricsVisibility();
  savePreferences();
});

for (const slider of [zoom, horizontal, vertical]) {
  slider.addEventListener('input', () => {
    preferences.custom = { zoom: Number(zoom.value), horizontal: Number(horizontal.value), vertical: Number(vertical.value) };
    chooseMode('custom');
  });
}
byId('reset-framing').addEventListener('click', () => {
  preferences.custom = { zoom: 150, horizontal: 50, vertical: 50 };
  chooseMode('fit');
});

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    show('error', 'Fullscreen is unavailable.');
  }
}

fullscreenButton.addEventListener('click', toggleFullscreen);
stage.addEventListener('dblclick', toggleFullscreen);
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'F11') {
    event.preventDefault();
    void toggleFullscreen();
    return;
  }
  if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
  const mode = { '1': 'fit', '2': 'focus', '3': 'custom' }[event.key];
  if (mode) { event.preventDefault(); chooseMode(mode); }
  else if (event.key.toLowerCase() === 'i') { event.preventDefault(); metricsButton.click(); }
});
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
window.addEventListener('pagehide', () => {
  closing = true;
  stop();
});
chooseMode(preferences.mode, false);
updateMetricsVisibility();
