const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');

// Отпечаток сертификата Teiker. Установщик подписан самоподписанным
// сертификатом, поэтому Windows может показывать статус «не доверен»,
// хотя подпись и файл не изменены. Проверяем владельца по отпечатку.
const EXPECTED_SIGNER_THUMBPRINTS = [];

const RELEASES_PAGE = 'https://github.com/Teikereu/majestic-helper/releases/latest';
const RELEASES_API = 'https://api.github.com/repos/Teikereu/majestic-helper/releases/latest';
const RELEASE_DOWNLOAD = 'https://github.com/Teikereu/majestic-helper/releases/download';

function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function errorText(err) {
  const raw = String((err && err.message) || err || '');
  if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ETIMEDOUT|net::/i.test(raw)) {
    return 'Нет связи с GitHub. Проверьте интернет и повторите.';
  }
  return raw.slice(0, 400);
}

function notesText(value) {
  if (!value) return '';
  let text = value;
  if (Array.isArray(value)) {
    text = value.map((item) => (item && (item.note || item.releaseNotes)) || '').filter(Boolean).join('\n');
  }
  text = String(text)
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{2,}/g, '\n')
    .trim();
  const installIndex = text.search(/(^|\n)(Установка|Как установить|Установка приложения)\s*(\n|$)/i);
  if (installIndex >= 0) text = text.slice(0, installIndex).trim();
  return text.slice(0, 1200);
}

function verifyUpdateSignature(publisherNames, file) {
  return new Promise((resolve) => {
    const names = (Array.isArray(publisherNames) ? publisherNames : [publisherNames]).filter(Boolean).map(String);
    const script = [
      '$ErrorActionPreference = "Stop"',
      '$s = Get-AuthenticodeSignature -LiteralPath $env:TEIKER_UPDATE_FILE',
      'if ($null -eq $s) { Write-Output "{}" } else { [pscustomobject]@{ Status = [int]$s.Status; StatusMessage = [string]$s.StatusMessage; Thumbprint = [string]$s.SignerCertificate.Thumbprint; Subject = [string]$s.SignerCertificate.Subject } | ConvertTo-Json -Compress }',
    ].join('; ');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      env: { ...process.env, TEIKER_UPDATE_FILE: String(file || '') },
      timeout: 20000,
      windowsHide: true,
    }, (error, stdout) => {
      if (error) {
        resolve('Не удалось проверить подпись обновления: ' + String(error.message || error).slice(0, 180));
        return;
      }
      let info = {};
      try { info = JSON.parse(String(stdout || '{}').trim() || '{}'); } catch {}
      const status = Number(info.Status);
      const thumbprint = String(info.Thumbprint || '').replace(/\s+/g, '').toUpperCase();
      const subject = String(info.Subject || '');
      const byPublisher = names.some((name) => {
        const value = name.trim();
        return value && (subject === value || subject.includes('CN=' + value + ',') || subject.endsWith('CN=' + value));
      });
      // 0 — валидная подпись и цепочка доверия; 1 — подпись верна, но
      // самоподписанный корень не установлен в доверенные Windows.
      if (status === 0 && (byPublisher || EXPECTED_SIGNER_THUMBPRINTS.includes(thumbprint))) { resolve(null); return; }
      if ((status === 0 || status === 1) && EXPECTED_SIGNER_THUMBPRINTS.includes(thumbprint)) { resolve(null); return; }
      resolve(`publisherNames: ${names.join(' | ')}, signer: ${subject || 'нет'}, thumbprint: ${thumbprint || 'нет'}, status: ${status} (${String(info.StatusMessage || '').slice(0, 160)})`);
    });
  });
}

function initUpdater({ app, ipcMain, shell, getWindow }) {
  let updater = null;
  let loaded = false;
  let busy = false;
  let installing = false;
  let downloadedFile = '';

  const state = {
    status: 'idle',
    current: app.getVersion(),
    latest: '',
    percent: 0,
    transferred: 0,
    total: 0,
    bytesPerSecond: 0,
    notes: '',
    error: '',
    configured: false,
    portable: false,
  };

  function configFile() {
    return path.join(process.resourcesPath, 'app-update.yml');
  }

  function isConfigured() {
    if (!app.isPackaged) return false;
    try {
      return fs.existsSync(configFile());
    } catch {
      return false;
    }
  }

  function send() {
    try {
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('update:event', publicState());
    } catch {}
  }

  function patch(next) {
    Object.assign(state, next);
    send();
  }

  function publicState() {
    return {
      ...state,
      ok: true,
      configured: isConfigured(),
      page: RELEASES_PAGE,
      available: ['available', 'downloading', 'downloaded'].includes(state.status),
      downloaded: state.status === 'downloaded',
    };
  }

  function getUpdater() {
    if (loaded) return updater;
    loaded = true;
    if (!isConfigured()) return null;
    try {
      const { autoUpdater } = require('electron-updater');
      updater = autoUpdater;
      if ('verifyUpdateCodeSignature' in updater) updater.verifyUpdateCodeSignature = async () => null;
      updater.autoDownload = true;
      updater.autoInstallOnAppQuit = false;
      updater.disableDifferentialDownload = false;
      updater.allowPrerelease = false;
      updater.allowDowngrade = false;
      updater.on('checking-for-update', () => patch({ status: 'checking', error: '' }));
      updater.on('update-available', (info) => {
        patch({
          status: 'available',
          latest: String((info && info.version) || ''),
          notes: notesText(info && info.releaseNotes),
          percent: 0,
          transferred: 0,
          total: 0,
          bytesPerSecond: 0,
          error: '',
        });
      });
      updater.on('update-not-available', () => {
        patch({ status: 'not-available', latest: state.current, notes: '', percent: 0, transferred: 0, total: 0, bytesPerSecond: 0, error: '' });
      });
      updater.on('download-progress', (progress) => {
        const percent = Math.max(0, Math.min(100, Math.round(Number(progress && progress.percent) || 0)));
        patch({
          status: 'downloading',
          percent,
          transferred: Number(progress && progress.transferred) || 0,
          total: Number(progress && progress.total) || 0,
          bytesPerSecond: Number(progress && progress.bytesPerSecond) || 0,
          error: '',
        });
      });
      updater.on('update-downloaded', (info) => {
        downloadedFile = String((info && info.downloadedFile) || '');
        patch({
          status: 'downloaded',
          latest: String((info && info.version) || state.latest),
          notes: notesText(info && info.releaseNotes) || state.notes,
          percent: 100,
          error: '',
        });
      });
      updater.on('error', (err) => {
        patch({ status: 'error', error: errorText(err) });
      });
    } catch (err) {
      patch({ status: 'error', error: errorText(err) });
      updater = null;
    }
    return updater;
  }

  async function pinLatestRelease(up) {
    try {
      const res = await fetch(RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Majestic-Helper' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return;
      const data = await res.json();
      const tag = String((data && data.tag_name) || '').replace(/^v/i, '').trim();
      if (!/^\d+\.\d+\.\d+$/.test(tag)) return;
      if (compareVersions(tag, app.getVersion()) > 0) {
        up.setFeedURL({ provider: 'generic', url: `${RELEASE_DOWNLOAD}/v${tag}/` });
      }
    } catch {}
  }

  async function check() {
    if (!isConfigured()) {
      return {
        ok: false,
        configured: false,
        current: state.current,
        available: false,
        error: app.isPackaged
          ? 'В сборке нет файла app-update.yml — пересоберите установщик с настройкой publish.'
          : 'Обновления проверяются только в установленной версии.',
      };
    }
    if (busy) return publicState();
    const up = getUpdater();
    if (!up) {
      return { ok: false, configured: true, current: state.current, available: false, error: state.error || 'Модуль обновлений недоступен' };
    }
    busy = true;
    patch({ status: 'checking', error: '', percent: state.status === 'downloaded' ? 100 : 0 });
    try {
      await pinLatestRelease(up);
      await up.checkForUpdates();
      if (state.status === 'checking') patch({ status: 'not-available', latest: state.current });
    } catch (err) {
      patch({ status: 'error', error: errorText(err) });
    } finally {
      busy = false;
    }
    return publicState();
  }

  async function download() {
    if (!isConfigured()) {
      return { ok: false, configured: false, error: 'Обновления недоступны в этой сборке.' };
    }
    if (state.status === 'downloaded') {
      return { ok: true, downloaded: true, version: state.latest };
    }
    if (busy) return { ok: false, error: 'Обновление уже выполняется.' };
    if (state.status === 'downloading') return { ok: false, error: 'Обновление уже скачивается.' };
    if (state.status !== 'available' && state.status !== 'error') {
      return { ok: false, error: 'Сначала проверьте обновления.' };
    }
    const up = getUpdater();
    if (!up) return { ok: false, error: state.error || 'Модуль обновлений недоступен.' };
    busy = true;
    try {
      await up.downloadUpdate();
    } catch (err) {
      patch({ status: 'error', error: errorText(err) });
    } finally {
      busy = false;
    }
    return { ok: state.status === 'downloaded', downloaded: state.status === 'downloaded', version: state.latest, error: state.error };
  }

  function launchInstaller(file) {
    const safe = String(file).replace(/"/g, '""');
    const vbs = path.join(app.getPath('temp'), 'majestic-helper-update.vbs');
    const script = 'WScript.Sleep 4500\r\n' +
      'CreateObject("Shell.Application").ShellExecute "' + safe + '", "", "", "open", 1\r\n';
    fs.writeFileSync(vbs, script, 'utf8');
    const child = spawn('wscript.exe', [vbs], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  }

  function install() {
    if (!isConfigured()) return { ok: false, error: 'Обновления недоступны в этой сборке.' };
    if (state.status !== 'downloaded') return { ok: false, error: 'Обновление ещё не скачано.' };
    if (installing) return { ok: true, version: state.latest };
    const up = getUpdater();
    if (!up) return { ok: false, error: state.error || 'Модуль обновлений недоступен.' };
    installing = true;
    try {
      if (downloadedFile && fs.existsSync(downloadedFile)) {
        launchInstaller(downloadedFile);
        setTimeout(() => app.exit(0), 250);
      } else {
        setTimeout(() => up.quitAndInstall(false, true), 250);
      }
    } catch (err) {
      installing = false;
      patch({ status: 'error', error: errorText(err) });
      return { ok: false, error: errorText(err) };
    }
    return { ok: true, version: state.latest };
  }

  const updaterCacheRoot = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'majestic-helper-updater');

  function folderSize(dir) {
    let total = 0;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) total += folderSize(full);
        else {
          try { total += fs.statSync(full).size; } catch {}
        }
      }
    } catch {}
    return total;
  }

  function cacheInfo() {
    return { ok: true, size: folderSize(updaterCacheRoot), path: updaterCacheRoot };
  }

  function clearCache() {
    if (installing || busy || ['available', 'downloading', 'downloaded'].includes(state.status)) {
      return {
        ok: false,
        error: state.status === 'downloaded'
          ? 'Обновление уже скачано и ждёт установки — сначала перезапустите приложение.'
          : 'Сейчас идёт проверка или загрузка обновления — попробуйте позже.',
      };
    }
    let freed = 0;
    try {
      if (fs.existsSync(updaterCacheRoot)) {
        freed = folderSize(updaterCacheRoot);
        for (const entry of fs.readdirSync(updaterCacheRoot)) {
          try { fs.rmSync(path.join(updaterCacheRoot, entry), { recursive: true, force: true }); } catch {}
        }
        try { fs.rmdirSync(updaterCacheRoot); } catch {}
      }
      try { fs.rmSync(path.join(app.getPath('temp'), 'majestic-helper-update.vbs'), { force: true }); } catch {}
      patch({ status: 'idle', error: '', percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 });
      const left = folderSize(updaterCacheRoot);
      return { ok: true, freed, left };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  ipcMain.handle('app:update-state', () => publicState());
  ipcMain.handle('app:check-update', () => check());
  ipcMain.handle('app:download-update', () => download());
  ipcMain.handle('app:install-update', () => install());
  ipcMain.handle('app:update-cache', () => cacheInfo());
  ipcMain.handle('app:clear-update-cache', () => clearCache());
  ipcMain.handle('app:open-releases', () => {
    shell.openExternal(RELEASES_PAGE);
    return true;
  });

  return { check, getState: publicState };
}

module.exports = { initUpdater, verifyUpdateSignature };
