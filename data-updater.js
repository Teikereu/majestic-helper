const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DATA_BASE = 'https://raw.githubusercontent.com/Teikereu/majestic-helper/refs/heads/data/';
const MANIFEST_URL = DATA_BASE + 'manifest.json';
const RETRY_DOWN_MS = 60 * 60 * 1000;

function initDataUpdater({ app, ipcMain, getWindow }) {
  const cacheDir = path.join(app.getPath('userData'), 'data');
  const rulesPath = path.join(cacheDir, 'rules.json');
  const lawsPath = path.join(cacheDir, 'laws.json');
  const manifestPath = path.join(cacheDir, 'manifest.json');
  const diffPath = path.join(cacheDir, 'diff.json');
  const schedulePath = path.join(cacheDir, 'schedule.json');
  let busy = false;
  let timer = null;

  const state = {
    status: 'idle',
    current: 0,
    remote: 0,
    percent: 0,
    updated: false,
    error: '',
    auto: false,
  };

  function readJson(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  }

  const schedule0 = readJson(schedulePath) || {};

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function publicState() {
    const sc = readSchedule();
    return {
      status: state.status,
      current: currentVersion(),
      remote: state.remote,
      percent: state.percent,
      updated: state.updated,
      error: state.error,
      version: currentVersion(),
      auto: !!state.auto,
      lastCheckAt: Number(sc.lastCheckAt) || 0,
      lastCheckDay: String(sc.lastCheckDay || ''),
      lastUpdateAt: Number(sc.lastUpdateAt) || 0,
      checkedToday: String(sc.lastCheckDay || '') === todayKey(),
    };
  }

  function send(data) {
    Object.assign(state, data);
    try {
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('data:event', publicState());
    } catch {}
  }

  function readSchedule() {
    const s = readJson(schedulePath);
    return s && typeof s === 'object' ? s : {};
  }

  function saveSchedule(patch) {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(schedulePath, JSON.stringify({ ...readSchedule(), ...patch }, null, 2), 'utf8');
    } catch {}
  }

  function currentManifest() {
    const manifest = readJson(manifestPath);
    if (!manifest || !manifest.version) return null;
    return manifest;
  }

  function flattenData(docs, kind) {
    const map = new Map();
    for (const doc of Array.isArray(docs) ? docs : []) {
      const items = [];
      if (Array.isArray(doc.items)) items.push(...doc.items);
      for (const sec of Array.isArray(doc.sections) ? doc.sections : []) {
        if (Array.isArray(sec.items)) items.push(...sec.items);
      }
      for (const item of items) {
        if (!item || item.num == null) continue;
        const key = `${kind}:${doc.id}:${item.num}`;
        if (map.has(key)) continue;
        map.set(key, {
          key, kind,
          docId: String(doc.id || ''),
          docTitle: String(doc.title || ''),
          num: String(item.num),
          name: String(item.name || ''),
          text: String(item.text || ''),
          penalty: String(item.penalty || ''),
          extra: JSON.stringify([item.notes || [], item.bullets || []]),
        });
      }
    }
    return map;
  }

  function clipText(value, len = 220) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text.length > len ? text.slice(0, len - 1).trim() + '…' : text;
  }

  function buildDiff(oldRules, oldLaws, newRules, newLaws, version) {
    if (!Array.isArray(oldRules) || !Array.isArray(oldLaws)) return null;
    const before = new Map([...flattenData(oldRules, 'rule'), ...flattenData(oldLaws, 'law')]);
    const after = new Map([...flattenData(newRules, 'rule'), ...flattenData(newLaws, 'law')]);
    const changes = [];
    let added = 0, removed = 0, changed = 0;
    for (const [key, next] of after) {
      const prev = before.get(key);
      if (!prev) {
        added += 1;
        if (changes.length < 300) changes.push({ type: 'added', key, kind: next.kind, docTitle: next.docTitle, num: next.num, name: next.name, text: clipText(next.text) });
      } else if (prev.name !== next.name || prev.text !== next.text || prev.penalty !== next.penalty || prev.extra !== next.extra) {
        changed += 1;
        if (changes.length < 300) changes.push({ type: 'changed', key, kind: next.kind, docTitle: next.docTitle, num: next.num, name: next.name, before: clipText(prev.text, 140), after: clipText(next.text, 140) });
      }
    }
    for (const [key, prev] of before) {
      if (after.has(key)) continue;
      removed += 1;
      if (changes.length < 300) changes.push({ type: 'removed', key, kind: prev.kind, docTitle: prev.docTitle, num: prev.num, name: prev.name, text: clipText(prev.text) });
    }
    return { version, at: new Date().toISOString(), added, removed, changed, total: added + removed + changed, changes };
  }

  function bundledVersion() {
    const m = readJson(path.join(__dirname, 'app', 'data', 'manifest.json'));
    return m && m.version ? Number(m.version) || 0 : 0;
  }

  function currentVersion() {
    const manifest = currentManifest();
    if (manifest) return Number(manifest.version) || 0;
    return bundledVersion();
  }

  function readSnapshot() {
    try {
      const bundledDir = path.join(__dirname, 'app', 'data');
      let manifest = currentManifest();
      let rules = manifest ? readJson(rulesPath) : null;
      let laws = manifest ? readJson(lawsPath) : null;
      let diff = manifest ? readJson(diffPath) : null;
      // На первом запуске кэша ещё нет — читаем базу, встроенную в установщик.
      if (!manifest || !Array.isArray(rules) || !rules.length || !Array.isArray(laws) || !laws.length) {
        manifest = readJson(path.join(bundledDir, 'manifest.json'));
        if (!manifest) return null;
        rules = readJson(path.join(bundledDir, 'rules.json'));
        laws = readJson(path.join(bundledDir, 'laws.json'));
        diff = null;
      }
      if (!Array.isArray(rules) || !rules.length || !Array.isArray(laws) || !laws.length) return null;
      return {
        rules, laws,
        version: Number(manifest.version) || 0,
        updatedAt: String(manifest.updatedAt || ''),
        diff,
      };
    } catch { return null; }
  }

  function validFileInfo(info, name) {
    return info && info.file === name && /^[a-f0-9]{64}$/i.test(String(info.sha256 || '')) && Number(info.size) > 0;
  }

  function validateManifest(manifest) {
    if (!manifest || !manifest.version) throw new Error('Некорректный manifest.json');
    if (!validFileInfo(manifest.rules, 'rules.json')) throw new Error('Некорректные данные rules.json');
    if (!validFileInfo(manifest.laws, 'laws.json')) throw new Error('Некорректные данные laws.json');
    return manifest;
  }

  async function getJson(url, timeout = 15000) {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'Majestic-Helper-data' },
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function downloadFile(info) {
    const res = await fetch(DATA_BASE + info.file + '?t=' + Date.now(), {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'Majestic-Helper-data' },
      signal: AbortSignal.timeout(90000),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' для ' + info.file);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (Number(info.size) && buffer.length !== Number(info.size)) throw new Error('Размер ' + info.file + ' не совпал');
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    if (hash.toLowerCase() !== String(info.sha256).toLowerCase()) throw new Error('SHA-256 ' + info.file + ' не совпал');
    return buffer;
  }

  function replaceFile(target, buffer, tmpName) {
    fs.mkdirSync(cacheDir, { recursive: true });
    const tmp = path.join(cacheDir, tmpName);
    fs.writeFileSync(tmp, buffer);
    try { fs.rmSync(target, { force: true }); } catch {}
    fs.renameSync(tmp, target);
  }

  async function check({ download = false, auto = false } = {}) {
    if (busy) return { ...publicState(), ok: true, available: false, skipped: true };
    busy = true;
    state.status = 'checking';
    state.error = '';
    state.updated = false;
    send({ status: 'checking', error: '', updated: false, percent: 0, auto });
    try {
      const manifest = validateManifest(await getJson(MANIFEST_URL + '?t=' + Date.now()));
      const remote = Number(manifest.version) || 0;
      const current = currentVersion();
      state.remote = remote;
      const oldManifest = currentManifest();
      const lawsChanged = !!oldManifest && !!oldManifest.laws && !!manifest.laws
        && String(oldManifest.laws.sha256) !== String(manifest.laws.sha256);
      const rulesChanged = !!oldManifest && !!oldManifest.rules && !!manifest.rules
        && String(oldManifest.rules.sha256) !== String(manifest.rules.sha256);
      const hasCache = !!oldManifest;
      if (!remote || (remote < current && !lawsChanged && !rulesChanged)) {
        saveSchedule({ lastCheckAt: Date.now(), lastCheckDay: todayKey(), lastCheckStatus: 'current' });
        send({ status: 'current', remote, percent: 0 });
        return { ok: true, available: false, updated: false, current, remote };
      }
      send({ status: 'available', remote, percent: 0 });
      if (!download) {
        saveSchedule({ lastCheckAt: Date.now(), lastCheckDay: todayKey(), lastCheckStatus: 'available' });
        return { ok: true, available: true, updated: false, current, remote, updatedAt: manifest.updatedAt };
      }

      // Если кэша ещё нет — просто фиксируем, что база встроенная актуальна, ничего не качаем,
      // пока версия data-ветки не станет новее. (При первом запуске manifest.version == встроенной.)
      if (!hasCache && remote <= current) {
        saveSchedule({ lastCheckAt: Date.now(), lastCheckDay: todayKey(), lastCheckStatus: 'current' });
        send({ status: 'current', remote, percent: 0 });
        return { ok: true, available: false, updated: false, current, remote };
      }

      send({ status: 'downloading', remote, percent: 5 });
      const rulesBuffer = await downloadFile(manifest.rules);
      send({ status: 'downloading', remote, percent: 50 });
      const lawsBuffer = await downloadFile(manifest.laws);
      const oldRules = readJson(rulesPath);
      const oldLaws = readJson(lawsPath);
      const newRules = JSON.parse(rulesBuffer.toString('utf8'));
      const newLaws = JSON.parse(lawsBuffer.toString('utf8'));
      const diff = buildDiff(oldRules, oldLaws, newRules, newLaws, remote);
      send({ status: 'downloading', remote, percent: 85 });
      replaceFile(rulesPath, rulesBuffer, 'rules.json.tmp');
      replaceFile(lawsPath, lawsBuffer, 'laws.json.tmp');
      replaceFile(manifestPath, Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'), 'manifest.json.tmp');
      if (diff) replaceFile(diffPath, Buffer.from(JSON.stringify(diff, null, 2), 'utf8'), 'diff.json.tmp');
      saveSchedule({ lastCheckAt: Date.now(), lastCheckDay: todayKey(), lastCheckStatus: 'updated', lastUpdateAt: Date.now() });
      send({ status: 'downloaded', remote, percent: 100, updated: true });
      return { ok: true, available: true, updated: true, current: remote, remote, updatedAt: manifest.updatedAt };
    } catch (err) {
      const message = String((err && err.message) || err || 'Не удалось обновить базу').slice(0, 240);
      saveSchedule({ lastCheckAt: Date.now(), lastAttemptAt: Date.now(), lastCheckStatus: 'error' });
      send({ status: 'error', error: message, percent: 0, auto });
      return { ok: false, available: false, updated: false, current: currentVersion(), error: message };
    } finally {
      busy = false;
    }
  }

  // Ежедневная проверка базы: раз в сутки (по локальной дате), плюс повтор через час при ошибке.
  function dueForDailyCheck() {
    const sc = readSchedule();
    if (String(sc.lastCheckDay || '') === todayKey()) return false;
    const lastAttempt = Number(sc.lastAttemptAt) || 0;
    if (lastAttempt && Date.now() - lastAttempt < RETRY_DOWN_MS) return false;
    return true;
  }

  async function dailyTick() {
    if (busy || !dueForDailyCheck()) return;
    try { await check({ download: true, auto: true }); } catch {}
  }

  function startDailySchedule() {
    clearInterval(timer);
    timer = setInterval(dailyTick, 30 * 60 * 1000);
    timer.unref?.();
    setTimeout(dailyTick, 8000).unref?.();
  }

  ipcMain.on('data:snapshot', (e) => {
    e.returnValue = readSnapshot();
  });
  ipcMain.handle('data:state', () => publicState());
  ipcMain.handle('data:check', () => check({ download: false }));
  ipcMain.handle('data:update', () => check({ download: true }));
  ipcMain.handle('data:update-laws', () => check({ download: true }));

  startDailySchedule();

  return { check, readSnapshot, getState: publicState };
}

module.exports = { initDataUpdater };
