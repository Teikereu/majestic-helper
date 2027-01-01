const DiscordRPC = require('discord-rpc');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CLIENT_ID = '1582774549458714696';
const DOWNLOAD_URL = 'https://github.com/Teikereu/majestic-helper/releases/latest';
const GITHUB_URL = 'https://github.com/Teikereu/majestic-helper';
const REPO_SHORT = 'github.com/Teikereu/majestic-helper';

function initDiscordPresence({ ipcMain, getWindow, app }) {
  let client = null;
  let ready = false;
  let enabled = false;
  let clientId = DEFAULT_CLIENT_ID;
  let lastError = '';
  let attempt = 0;
  let retryTimer = null;
  let activity = {
    details: 'Ищет правила и законы',
    state: REPO_SHORT,
  };

  function configPath() {
    try {
      return path.join(app.getPath('userData'), 'discord-presence.json');
    } catch {
      return '';
    }
  }

  function loadConfig() {
    try {
      const file = configPath();
      if (!file || !fs.existsSync(file)) return {};
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function saveConfig() {
    try {
      const file = configPath();
      if (!file) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ enabled, clientId: DEFAULT_CLIENT_ID }, null, 2), 'utf8');
    } catch {}
  }

  function state() {
    return { ok: ready, enabled, clientId: DEFAULT_CLIENT_ID, error: lastError };
  }

  function makeActivity() {
    return {
      details: String(activity.details || 'Ищет правила и законы').slice(0, 128),
      state: String(activity.state || REPO_SHORT).slice(0, 128),
      instance: false,
      buttons: [
        { label: 'Скачать Helper', url: DOWNLOAD_URL },
        { label: 'GitHub', url: GITHUB_URL },
      ],
    };
  }

  function send(payload) {
    try {
      const w = getWindow && getWindow();
      if (w && !w.isDestroyed()) w.webContents.send('discord:event', payload);
    } catch {}
  }

  async function pushActivity() {
    if (!ready || !client) return false;
    try {
      await client.setActivity(makeActivity());
      lastError = '';
      return true;
    } catch (err) {
      lastError = String((err && err.message) || err).slice(0, 200);
      return false;
    }
  }

  function clearRetry() {
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  }

  async function disconnect() {
    ready = false;
    if (client) {
      try { await client.destroy(); } catch {}
      client = null;
    }
  }

  function scheduleReconnect() {
    clearRetry();
    if (!enabled) return;
    const delay = Math.min(30000, 2000 * Math.pow(1.5, attempt));
    attempt = Math.min(attempt + 1, 6);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect({ silent: true });
    }, delay);
    retryTimer.unref?.();
  }

  async function connect({ silent = false } = {}) {
    clearRetry();
    await disconnect();
    lastError = '';
    if (!enabled) { send(state()); return { ok: false, enabled: false, clientId: DEFAULT_CLIENT_ID, error: '' }; }
    clientId = DEFAULT_CLIENT_ID;
    if (!/^\d{17,20}$/.test(String(clientId))) {
      lastError = 'Не задан Application ID приложения';
      send(state());
      return state();
    }
    if (!silent) send({ ok: false, enabled: true, clientId, error: '', connecting: true });
    try {
      const instance = new DiscordRPC.Client({ transport: 'ipc' });
      client = instance;
      instance.on('ready', () => {
        ready = true;
        lastError = '';
        instance.setActivity(makeActivity()).catch((err) => {
          lastError = String((err && err.message) || err).slice(0, 200);
          send(state());
        });
        send(state());
      });
      instance.on('disconnected', () => {
        ready = false;
        send(state());
        if (client === instance && enabled) scheduleReconnect();
      });
      instance.on('error', (err) => {
        lastError = String((err && err.message) || err).slice(0, 200);
        send(state());
      });
      await Promise.race([
        instance.login({ clientId: String(clientId) }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Discord не запущен или IPC недоступен')), 8000)),
      ]);
      if (client !== instance) return state();
      ready = Boolean(instance.user);
      await pushActivity();
      send(state());
      return state();
    } catch (err) {
      lastError = String((err && err.message) || err).slice(0, 200);
      await disconnect();
      send(state());
      scheduleReconnect();
      return state();
    }
  }

  const saved = loadConfig();
  enabled = Boolean(saved.enabled);
  clientId = DEFAULT_CLIENT_ID;
  if (enabled) setImmediate(() => connect({ silent: true }));

  ipcMain.handle('discord:set', async (_e, options = {}) => {
    enabled = Boolean(options.enabled);
    clientId = DEFAULT_CLIENT_ID;
    attempt = 0;
    saveConfig();
    return connect();
  });
  ipcMain.handle('discord:activity', async (_e, data = {}) => {
    if (data && data.details) activity.details = String(data.details).slice(0, 128);
    if (data && data.state) activity.state = String(data.state).slice(0, 128);
    if (!ready && enabled) { await pushActivity(); return false; }
    return pushActivity();
  });
  ipcMain.handle('discord:state', () => state());

  return { connect, state, pushActivity, clientId: DEFAULT_CLIENT_ID };
}

module.exports = { initDiscordPresence, DEFAULT_CLIENT_ID };
