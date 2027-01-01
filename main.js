const { app, BrowserWindow, ipcMain, globalShortcut, shell, screen, Tray, Menu, nativeImage, dialog, Notification, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn, execFileSync } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');
const { initUpdater } = require('./updater');
const { initDataUpdater } = require('./data-updater');
const { initDiscordPresence } = require('./discord-presence');
const { initSemantic, initIpc } = require('./semantic');

// Голосовой вызов приходит из глобального хука/хоткея без жеста в окне:
// разрешаем Chromium запускать AudioContext без пользовательского актива.
try { app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); } catch {}

let uiohook = null;
try {
  uiohook = require('uiohook-napi').uIOhook;
} catch (err) {
  console.error('[uiohook]', err && err.message);
}
let mouseHookActive = false;
let mouseHookSuspended = false;
let lastVoiceTriggerAt = 0;
let voiceTranscribeBusy = false;
let voiceProc = null;
let voiceCancelRequested = false;

try {
  app.setPath('userData', path.join(app.getPath('appData'), 'majestic-helper'));
} catch {}

function voiceRoot() { return path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'MajesticHelper', 'voice'); }
function binDir() { return path.join(voiceRoot(), 'bin'); }
function modelDir() { return path.join(voiceRoot(), 'models'); }
const WHISPER_ZIP = 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.2/whisper-bin-x64.zip';
const MODELS = {
  base: { url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin', file: 'ggml-base.bin', size: 147951465 },
  small: { url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin', file: 'ggml-small.bin', size: 487601967 },
};

let win = null;
let tray = null;
let quitting = false;
let trayHintShown = false;
let pinned = false;
let compactMode = false;
let normalBounds = null;
let suppressHideHint = false;
let compactSettings = { width: 520, height: 760, opacity: 0.96, position: 'top-right', font: 14 };
const DEFAULT_HOTKEYS = { voice: 'Control+Shift+Space', compact: 'Control+Shift+M' };
let hotkeys = { ...DEFAULT_HOTKEYS };
function findExe(dir) {
  try {
    for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, name.name);
      if (name.isDirectory()) {
        const found = findExe(p);
        if (found) return found;
      } else if (name.name.toLowerCase() === 'whisper-cli.exe') {
        return p;
      }
    }
  } catch {}
  return null;
}

function modelInstalled(key) {
  try {
    const m = MODELS[key];
    if (!m) return false;
    const st = fs.statSync(path.join(modelDir(), m.file));
    return st.isFile() && st.size >= m.size * 0.9;
  } catch {
    return false;
  }
}

function voiceState() {
  const exe = fs.existsSync(binDir()) ? findExe(binDir()) : null;
  const models = Object.entries(MODELS)
    .map(([key, m]) => ({ key, file: m.file, size: m.size, installed: modelInstalled(key) }))
    .filter((m) => m.installed);
  // Голосовой поиск всегда работает через быструю base — она обязательна для готовности модуля.
  return { exe: exe || null, models, ready: Boolean(exe) && modelInstalled('base') };
}

async function download(url, dest, onProgress) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length') || 0);
  let done = 0;
  let last = 0;
  const stream = Readable.fromWeb(res.body);
  stream.on('data', (chunk) => {
    done += chunk.length;
    const now = Date.now();
    if (onProgress && now - last > 200) {
      last = now;
      onProgress({ done, total });
    }
  });
  await pipeline(stream, fs.createWriteStream(dest + '.part'));
  fs.renameSync(dest + '.part', dest);
  if (onProgress) onProgress({ done, total, finished: true });
}

function run(cmd, args, opts = {}) {
  const { onSpawn, ...spawnOpts } = opts;
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, ...spawnOpts });
    if (typeof onSpawn === 'function') onSpawn(p);
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d.toString()));
    p.stderr.on('data', (d) => (err += d.toString()));
    p.on('error', reject);
    p.on('close', (code, signal) => resolve({ code, signal, out, err }));
  });
}

function machineGuid() {
  try {
    const out = execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    const m = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/);
    return m ? m[1].toLowerCase() : '';
  } catch {
    return '';
  }
}

function verifyInstallation() {
  if (!app.isPackaged || process.argv.includes('--smoke')) return true;
  const markerPath = path.join(path.dirname(app.getPath('exe')), 'installed.marker');
  if (!fs.existsSync(markerPath)) return true;
  let expected = '';
  try { expected = fs.readFileSync(markerPath, 'utf8').trim().toLowerCase(); } catch { return true; }
  if (!expected) return true;
  const actual = machineGuid();
  return actual ? actual === expected : true;
}

function isSafeGlobalAccel(acc) {
  const parts = String(acc || '').split('+').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return false;
  if (/^Mouse[3-5]$/.test(parts[0])) return true;
  if (parts.some((p) => ['Control', 'Alt', 'Super'].includes(p))) return true;
  const key = parts[parts.length - 1];
  return /^F([1-9]|1[0-9]|2[0-4])$/i.test(key)
    || ['Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Pause', 'ScrollLock'].includes(key);
}

function compareVersions(a, b) {  const pa = String(a || '').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

function triggerAction(action) {
  if (!win) return;
  // Голосовой вызов и вызов мини-режима поверх игры: окно появляется без кражи фокуса,
  // чтобы полноэкранная игра не сворачивалась и ввод не перехватывался.
  if (action === 'voice') {
    const now = Date.now();
    if (now - lastVoiceTriggerAt < 600) return;
    lastVoiceTriggerAt = now;
    if (!compactMode) applyCompactWindow(true);
    if (win.isMinimized()) win.restore();
    try { win.setAlwaysOnTop(true, 'screen-saver'); } catch {}
    win.showInactive();
    try { win.moveTop(); } catch {}
    win.webContents.send('hotkey:voice');
    return;
  }
  if (action === 'compact') {
    if (!win.isVisible()) applyCompactWindow(true);
    if (win.isMinimized()) win.restore();
    win.showInactive();
    win.webContents.send('hotkey:compact');
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  win.webContents.send('hotkey:compact');
}

function startMouseHook() {
  if (!uiohook || mouseHookActive) return mouseHookActive;
  try {
    uiohook.on('mousedown', (event) => {
      if (mouseHookSuspended) return;
      if (!event || typeof event.button !== 'number' || event.button < 3) return;
      const acc = 'Mouse' + event.button;
      for (const [action, value] of Object.entries(hotkeys)) {
        if (value === acc) {
          triggerAction(action);
          return;
        }
      }
    });
    uiohook.start();
    mouseHookActive = true;
  } catch (err) {
    console.error('[mousehook]', err && err.message);
  }
  return mouseHookActive;
}

function registerHotkeys(next) {
  mouseHookSuspended = false;
  for (const acc of Object.values(hotkeys)) {
    try { globalShortcut.unregister(acc); } catch {}
  }
  if (next && typeof next === 'object') {
    for (const action of Object.keys(DEFAULT_HOTKEYS)) {
      if (typeof next[action] === 'string') hotkeys[action] = next[action];
    }
  }
  const result = {};
  for (const [action, acc] of Object.entries(hotkeys)) {
    if (!acc) { result[action] = false; continue; }
    if (/^Mouse[3-5]$/.test(acc)) { result[action] = mouseHookActive; continue; }
    if (!isSafeGlobalAccel(acc)) { result[action] = false; continue; }
    try {
      result[action] = globalShortcut.register(acc, () => triggerAction(action));
    } catch {
      result[action] = false;
    }
  }
  return result;
}

function showWin() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  const iconPath = path.join(__dirname, 'app', 'icon.png');
  let image = nativeImage.createFromPath(iconPath);
  if (!image.isEmpty()) image = image.resize({ width: 20, height: 20 });
  tray = new Tray(image);
  tray.setToolTip('Majestic Helper');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Открыть Majestic Helper', click: () => { applyCompactWindow(false); showWin(); win.webContents.send('compact:set', false); } },
    { label: 'Мини-режим поверх игры', click: () => { applyCompactWindow(true); showWin(); win.webContents.send('compact:set', true); } },
    { label: 'Голосовой вопрос', click: () => { applyCompactWindow(true); showWin(); win.webContents.send('hotkey:voice'); } },
    { type: 'separator' },
    { label: 'Выход', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showWin);
  tray.on('double-click', showWin);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    thickFrame: false,
    show: false,
    backgroundColor: '#0b0f14',
    icon: path.join(__dirname, 'app', 'icon.png'),
    title: 'Majestic Helper',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      devTools: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  let shapeTimer = null;
  win.on('resize', () => {
    if (!compactMode) return;
    clearTimeout(shapeTimer);
    shapeTimer = setTimeout(applyWindowShape, 20);
  });
  win.on('close', (e) => {
    if (!quitting && tray) {
      e.preventDefault();
      if (compactMode) {
        applyCompactWindow(false);
        try { win.webContents.send('compact:set', false); } catch {}
      } else {
        win.hide();
      }
    }
  });
  win.on('hide', () => {
    if (suppressHideHint) { suppressHideHint = false; return; }
    if (trayHintShown || !tray) return;
    trayHintShown = true;
    try {
      tray.displayBalloon({
        title: 'Majestic Helper свёрнут в трей',
        content: 'Приложение продолжает работать. Кликните по иконке в трее, чтобы открыть его снова.',
      });
    } catch {}
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.on('console-message', (_e, ...rest) => {
    const details = rest[0];
    const message = details && typeof details === 'object' && 'message' in details ? details.message : rest[1];
    console.log('[renderer]', message);
  });
  if (process.argv.includes('--smoke')) {
    win.webContents.once('did-finish-load', async () => {
      try {
        const result = await win.webContents.executeJavaScript(`(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const out = { title: document.title, rules: (window.MH_RULES || []).length, laws: (window.MH_LAWS || []).length };
          if (${process.argv.includes('--voice-setup')}) {
            try {
              const sr = await window.majestic.voiceSetup({ model: 'base' });
              out.setup = sr.ok ? 'ok' : 'err:' + sr.error;
            } catch (e) { out.setup = 'throw:' + (e && e.message); }
          }
          const q = document.querySelector('#q');
          q.value = '1.15';
          q.dispatchEvent(new Event('input'));
          await wait(350);
          out.search115 = [...document.querySelectorAll('#results .result')].slice(0, 3).map((r) => r.querySelector('.result-num').textContent + ' / ' + r.querySelector('.result-doc').textContent);
          q.value = 'ограбление банка';
          q.dispatchEvent(new Event('input'));
          await wait(350);
          out.searchBank = [...document.querySelectorAll('#results .result')].slice(0, 3).map((r) => r.querySelector('.result-num').textContent + ' / ' + r.querySelector('.result-doc').textContent);
          document.querySelector('#aiInput').value = 'Я ехал на машине, меня подрезали, я вышел и застрелил водителя без отыгровки. Потом вернулся на место смерти и убил ещё раз.';
          document.querySelector('#aiRun').click();
          await wait(400);
          out.aiVerdict = document.querySelector('#aiResult .verdict h3')?.textContent || null;
          out.aiCards = document.querySelectorAll('#aiResult .result').length;
          document.querySelectorAll('.rail-btn[data-view]')[2].click();
          await wait(200);
          out.lawCards = document.querySelectorAll('#lawsList .doc-card').length;
          document.querySelector('#lawsList .doc-card')?.click();
          await wait(300);
          out.readerTitle = document.querySelector('#readerTitle')?.textContent || null;
          out.readerItems = document.querySelectorAll('#readerBody .law-item, #readerBody .rule-item').length;
          try {
            const st = await window.majestic.voiceStatus();            out.voiceReady = st.ready;
            try { out.appInfo = await window.majestic.appInfo(); }
            catch (e) { out.appInfo = 'err:' + (e && e.message); }
            try { out.update = await window.majestic.checkUpdate(); }
            catch (e) { out.update = 'err:' + (e && e.message); }
            try { out.hotkeys = await window.majestic.setHotkeys({ voice: 'Control+Shift+Space', compact: 'Control+Shift+M' }); }
            catch (e) { out.hotkeys = 'err:' + (e && e.message); }
            try { out.hotkeysSingle = await window.majestic.setHotkeys({ voice: 'F9', compact: 'Control+Shift+M' }); }
            catch (e) { out.hotkeysSingle = 'err:' + (e && e.message); }
            try { await window.majestic.setHotkeys({ voice: 'Control+Shift+Space', compact: 'Control+Shift+M' }); }
            catch (e) {}
            if (st.ready) {
              const sr = 16000, n = sr * 2;
              const buf = new ArrayBuffer(44 + n * 2);
              const dv = new DataView(buf);
              const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
              ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
              dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
              dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
              ws(36, 'data'); dv.setUint32(40, n * 2, true);
              const vr = await window.majestic.transcribe({ wav: buf, model: 'base' });
              out.voice = vr.ok ? 'ok:' + JSON.stringify(vr.text).slice(0, 40) : 'err:' + vr.error;
            }
          } catch (e) { out.voiceError = String(e && e.message); }
          await wait(900);
          out.whatsNew = {
            hidden: document.querySelector('#whatsNewModal').hidden,
            items: document.querySelectorAll('#whatsNewList li').length,
            version: document.querySelector('#whatsNewVersion')?.textContent || null,
          };
          return JSON.stringify(out);
        })()`);
        console.log('SMOKE', result);
      } catch (err) {
        console.log('SMOKE ERROR', err && err.message);
      }
      app.quit();
    });
  }
  win.on('maximize', () => win.webContents.send('win:state', { maximized: true }));
  win.on('unmaximize', () => win.webContents.send('win:state', { maximized: false }));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

try { app.setAppUserModelId('ru.majestic.helper'); } catch {}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWin();
  });

  app.whenReady().then(() => {
    if (!verifyInstallation()) {
      dialog.showErrorBox(
        'Majestic Helper',
        'Файлы приложения скопированы с другого компьютера или установка повреждена. Запустите установщик Majestic Helper.'
      );
      app.quit();
      return;
    }
    initDiscordPresence({ ipcMain, getWindow: () => win, app });
    initIpc();
    const dataUpdater = initDataUpdater({ app, ipcMain, getWindow: () => win });
    // Warmup the local semantic model/index in the background (does not block startup).
    initSemantic({
      getData: () => {
        const snap = dataUpdater.readSnapshot ? dataUpdater.readSnapshot() : null;
        if (!snap) return null;
        let terms = [];
        try {
          const src = fs.readFileSync(path.join(__dirname, 'app', 'rp-terms.js'), 'utf8');
          const winObj = {};
          new Function('window', src)(winObj);
          if (Array.isArray(winObj.MH_TERMS)) terms = winObj.MH_TERMS;
        } catch {}
        return { rules: snap.rules, laws: snap.laws, terms, version: snap.version };
      },
      warmup: true,
    }).catch((err) => console.error('[semantic] init', err && err.message));
    createWindow();
    try { createTray(); } catch (err) { console.error('[tray]', err && err.message); }
    registerHotkeys();
    startMouseHook();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (mouseHookActive && uiohook) {
    try { uiohook.stop(); } catch {}
  }
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.on('win:minimize', () => win && win.minimize());
ipcMain.on('win:maximize', () => {
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on('win:close', () => win && win.close());
ipcMain.handle('win:show', () => { showWin(); return true; });
ipcMain.handle('win:pin', (_e, value) => {
  if (!win) return false;
  pinned = typeof value === 'boolean' ? value : !pinned;
  win.setAlwaysOnTop(pinned, 'floating');
  return pinned;
});
function applyCompactSettings(opts) {
  if (!opts || typeof opts !== 'object') return compactSettings;
  const width = Math.max(360, Math.min(760, Number(opts.width) || compactSettings.width));
  const height = Math.max(420, Math.min(950, Number(opts.height) || compactSettings.height));
  const opacity = Math.max(0.5, Math.min(1, Number(opts.opacity) || compactSettings.opacity));
  const font = Math.max(11, Math.min(22, Number(opts.font) || compactSettings.font));
  const position = ['top-right', 'top-left', 'bottom-right', 'bottom-left', 'center'].includes(opts.position) ? opts.position : compactSettings.position;
  compactSettings = { width, height, opacity, position, font };
  return compactSettings;
}

function roundedWindowRects(w, h, r) {
  const radius = Math.max(0, Math.min(r, Math.floor(Math.min(w, h) / 2)));
  if (!radius) return [{ x: 0, y: 0, width: w, height: h }];
  const rects = [];
  for (let y = 0; y < radius; y++) {
    const dy = radius - y - 0.5;
    const inset = Math.round(radius - Math.sqrt(Math.max(0, radius * radius - dy * dy)));
    const width = w - inset * 2;
    if (width <= 0) continue;
    rects.push({ x: inset, y, width, height: 1 });
    rects.push({ x: inset, y: h - 1 - y, width, height: 1 });
  }
  const midH = h - radius * 2;
  if (midH > 0) rects.push({ x: 0, y: radius, width: w, height: midH });
  return rects;
}

function applyWindowShape() {
  if (!win) return;
  try {
    if (!compactMode) {
      if (typeof win.setShape === 'function') win.setShape([]);
      return;
    }
    if (typeof win.setShape !== 'function') return;
    const b = win.getBounds();
    const radius = capsuleMode ? Math.min(14, Math.floor(b.height / 2)) : 16;
    win.setShape(roundedWindowRects(b.width, b.height, radius));
  } catch {}
}

function applyCompactBounds() {
  if (!win || !compactMode) return;
  const area = screen.getDisplayMatching(win.getBounds()).workArea;
  const width = Math.min(compactSettings.width, area.width - 20);
  const height = Math.min(compactSettings.height, area.height - 20);
  let x = area.x + area.width - width - 16;
  let y = area.y + 16;
  if (compactSettings.position === 'top-left') x = area.x + 16;
  if (compactSettings.position === 'bottom-right') y = area.y + area.height - height - 16;
  if (compactSettings.position === 'bottom-left') { x = area.x + 16; y = area.y + area.height - height - 16; }
  if (compactSettings.position === 'center') { x = area.x + Math.round((area.width - width) / 2); y = area.y + Math.round((area.height - height) / 2); }
  win.setBounds({ x, y, width, height });
  win.setOpacity(compactSettings.opacity);
  applyWindowShape();
}

function capsuleBounds() {
  if (!win) return null;
  const area = screen.getDisplayMatching(win.getBounds()).workArea;
  const width = Math.min(220, area.width - 20);
  const height = Math.min(48, area.height - 20);
  let x = area.x + area.width - width - 16;
  let y = area.y + 16;
  if (compactSettings.position === 'top-left') x = area.x + 16;
  if (compactSettings.position === 'bottom-right') y = area.y + area.height - height - 16;
  if (compactSettings.position === 'bottom-left') { x = area.x + 16; y = area.y + area.height - height - 16; }
  if (compactSettings.position === 'center') { x = area.x + Math.round((area.width - width) / 2); y = area.y + Math.round((area.height - height) / 2); }
  return { x, y, width, height };
}

let capsuleMode = false;

function applyCapsule(value) {
  if (!win || !compactMode) return false;
  const next = typeof value === 'boolean' ? value : !capsuleMode;
  if (next === capsuleMode) return capsuleMode;
  capsuleMode = next;
  if (capsuleMode) {
    win.setMinimumSize(120, 30);
    const b = capsuleBounds();
    if (b) win.setBounds(b);
    win.setAlwaysOnTop(true, 'floating');
    applyWindowShape();
  } else {
    win.setMinimumSize(320, 380);
    applyCompactBounds();
    win.setAlwaysOnTop(true, 'floating');
  }
  return capsuleMode;
}

function capsuleState() {
  return { capsule: capsuleMode, compact: compactMode };
}

function applyCompactWindow(value, opts) {
  if (!win) return false;
  if (opts && typeof opts === 'object') applyCompactSettings(opts);
  const next = typeof value === 'boolean' ? value : !compactMode;
  if (next === compactMode) {
    if (compactMode) applyCompactBounds();
    return compactMode;
  }
  compactMode = next;
  capsuleMode = false;
  if (compactMode) {
    if (win.isMaximized()) win.unmaximize();
    normalBounds = win.getBounds();
    win.setMinimumSize(320, 380);
    applyCompactBounds();
    win.setAlwaysOnTop(true, 'floating');
  } else {
    // Выход из мини-режима: окно просто прячется, а не разворачивается в полное.
    // Полное окно откроется только по явному вызову (трей, второй запуск, горячая клавиша).
    win.setOpacity(1);
    win.setMinimumSize(900, 600);
    win.setAlwaysOnTop(pinned, 'floating');
    if (normalBounds) win.setBounds(normalBounds);
    applyWindowShape();
    suppressHideHint = true;
    win.hide();
  }
  return compactMode;
}
ipcMain.handle('win:compact', (_e, value, opts) => applyCompactWindow(value, opts));
ipcMain.handle('win:capsule', (_e, value) => applyCapsule(value));
ipcMain.handle('win:capsule-state', () => capsuleState());
ipcMain.handle('win:mini-settings', (_e, opts) => {
  applyCompactSettings(opts);
  if (compactMode) applyCompactBounds();
  return compactSettings;
});
ipcMain.handle('hotkeys:set', (_e, map) => registerHotkeys(map));
ipcMain.handle('hotkeys:suspend', () => {
  mouseHookSuspended = true;
  for (const acc of Object.values(hotkeys)) {
    try { globalShortcut.unregister(acc); } catch {}
  }
  return true;
});
ipcMain.handle('app:open', async (_e, url) => {
  const u = String(url || '');
  if (!/^(https?:\/\/|tg:\/\/)/i.test(u)) return false;
  try {
    await shell.openExternal(u);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('app:notify', (_e, data) => {
  try {
    if (!Notification.isSupported()) return false;
    const title = String((data && data.title) || 'Majestic Helper').slice(0, 120);
    const body = String((data && data.body) || '').slice(0, 300);
    const note = new Notification({ title, body, icon: path.join(__dirname, 'app', 'icon.png') });
    note.on('click', () => showWin());
    note.show();
    if (win && !win.isDestroyed()) {
      win.flashFrame(true);
      win.once('focus', () => win.flashFrame(false));
    }
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('app:info', () => ({ version: app.getVersion(), packaged: app.isPackaged, mouseHook: mouseHookActive }));
ipcMain.handle('app:save-share', (_e, payload) => {
  try {
    const dataUrl = String((payload && payload.dataUrl) || '');
    const m = dataUrl.match(/^data:image\/png;base64,(.+)$/);
    if (!m) return { ok: false, error: 'Некорректная карточка' };
    const buf = Buffer.from(m[1], 'base64');
    const safe = String((payload && payload.filename) || 'helper-card.png').replace(/[^0-9a-z._-]/gi, '_').slice(-80);
    const dir = path.join(app.getPath('pictures'), 'Majestic Helper');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, safe);
    fs.writeFileSync(file, buf);
    try { clipboard.writeImage(nativeImage.createFromBuffer(buf)); } catch {}
    try { shell.showItemInFolder(file); } catch {}
    return { ok: true, path: file };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});
ipcMain.handle('app:copy-text', (_e, text) => {
    try {
      clipboard.writeText(String(text || ''));
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('app:whats-new', () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'app', 'whats-new.json'), 'utf8'));
  } catch {
    return null;
  }
});
initUpdater({ app, ipcMain, shell, getWindow: () => win });

ipcMain.handle('app:open-update', (_e, url) => {
  if (/^https?:\/\//i.test(String(url))) shell.openExternal(String(url));
  return true;
});

ipcMain.handle('voice:status', () => voiceState());

ipcMain.handle('voice:setup', async (e, options = {}) => {
  // Всегда ставим обязательную быструю модель base: пользователь ничего не выбирает и не гадает.
  const modelKey = 'base';
  const model = MODELS[modelKey];
  try {
    if (!findExe(binDir())) {
      const zip = path.join(voiceRoot(), 'whisper.zip');
      await download(WHISPER_ZIP, zip, (p) => e.sender.send('voice:progress', { stage: 'Компоненты распознавания речи', ...p }));
      fs.mkdirSync(binDir(), { recursive: true });
      const res = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command',
        `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${binDir()}' -Force`]);
      if (res.code !== 0) throw new Error(res.err || 'Не удалось распаковать архив');
      fs.rmSync(zip, { force: true });
    }
    const dest = path.join(modelDir(), model.file);
    if (!modelInstalled(modelKey)) {
      await download(model.url, dest, (p) => e.sender.send('voice:progress', { stage: 'Голосовая модель', ...p }));
      if (!modelInstalled(modelKey)) throw new Error('Модель скачалась не полностью — попробуйте ещё раз');
    }
    return { ok: true, ...voiceState() };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('voice:transcribe', async (_e, payload) => {
  if (voiceTranscribeBusy) return { ok: false, error: 'Распознавание уже выполняется' };
  voiceTranscribeBusy = true;
  voiceCancelRequested = false;
  let dir = '';
  try {
    const state = voiceState();
    if (!state.exe || !state.models.length) return { ok: false, error: 'Голосовой модуль не установлен' };
    const installed = (key) => modelInstalled(key);
    let modelKey = installed('base') ? 'base' : (state.models[0] && state.models[0].key);
    if (!modelKey) return { ok: false, error: 'Голосовая модель не установлена' };
    const modelPath = path.join(modelDir(), MODELS[modelKey].file);
    if (!fs.existsSync(modelPath)) return { ok: false, error: 'Модель не найдена' };
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-voice-'));
    const wav = path.join(dir, 'speech.wav');
    const wavBuf = Buffer.from(payload.wav);
    fs.writeFileSync(wav, wavBuf);
    const base = path.join(dir, 'out');
    // Пока пользователь в GTA 5, игра уже забирает больше половины CPU:
    // держим распознавание на 3 потоках и ниже обычного приоритета, чтобы не упираться в 100%.
    const threads = Math.max(1, Math.min(3, (os.cpus()?.length || 4) - 1));
    const sampleRate = wavBuf.length >= 44 ? (wavBuf.readUInt32LE(24) || 16000) : 16000;
    const seconds = Math.max(1, Math.min(90, (wavBuf.length - 44) / 2 / sampleRate));
    // spawn() требует целое число миллисекунд: дробный timeout приводит к RangeError.
    const timeout = Math.round(Math.max(45000, Math.min(120000, 20000 + seconds * 7000)));
    const res = await run(state.exe, ['-m', modelPath, '-f', wav, '-l', 'ru', '--prompt', 'Правила проекта Majestic RP: правила криминальных организаций, пункт 1.1; статья 5.1; DM, DB, NLR, MG, FearRP, NonRP.', '-nt', '-otxt', '-of', base, '-t', String(threads)], {
      cwd: path.dirname(state.exe),
      timeout,
      killSignal: 'SIGKILL',
      onSpawn: (p) => {
        voiceProc = p;
        try {
          const low = os.constants && os.constants.priority ? os.constants.priority.PRIORITY_BELOW_NORMAL : 10;
          os.setPriority(p.pid, low);
        } catch {}
      },
    });
    voiceProc = null;
    if (voiceCancelRequested) return { ok: false, cancelled: true };
    if (res.code !== 0) {
      console.error('[voice] whisper failed', res.code, res.signal, (res.err || '').slice(-400));
      return { ok: false, error: res.signal ? 'Превышено время распознавания' : 'Ошибка распознавания речи' };
    }
    const txtPath = base + '.txt';
    let txt = fs.existsSync(txtPath) ? fs.readFileSync(txtPath, 'utf8').replace(/^\uFEFF/, '').trim() : '';
    if (/^(\[[^\]]+\]|\([^)]+\))$/u.test(txt)) txt = '';
    if (txt.length < 140 && /(редактор субтитров|корректор|продолжение следует|спасибо за просмотр|подписывайтесь|субтитры)/i.test(txt)) txt = '';
    return { ok: true, text: txt };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  } finally {
    voiceProc = null;
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
    voiceTranscribeBusy = false;
  }
});
ipcMain.handle('voice:cancel', () => {
  if (!voiceProc) return false;
  voiceCancelRequested = true;
  try { voiceProc.kill(); } catch {}
  return true;
});

const TG_BOT_URL = 'https://bot-1798001890-1709-teiker.bothost.tech';
ipcMain.handle('telegram:request', async (_e, payload = {}) => {
  try {
    const method = String(payload.method || 'GET').toUpperCase();
    const reqPath = String(payload.path || '');
    if (!reqPath.startsWith('/api/')) return { ok: false, error: 'Некорректный путь' };
    const headers = {};
    if (payload.apiKey) headers['X-Api-Key'] = String(payload.apiKey);
    if (payload.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(TG_BOT_URL + reqPath, {
      method,
      headers,
      body: payload.body !== undefined ? JSON.stringify(payload.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ...data, ok: res.ok && data.ok !== false, httpStatus: res.status };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});
