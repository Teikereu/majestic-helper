const { contextBridge, ipcRenderer } = require('electron');

let dataSnapshot = null;
try { dataSnapshot = ipcRenderer.sendSync('data:snapshot'); } catch {}

contextBridge.exposeInMainWorld('majestic', {
  dataSnapshot,
  minimize: () => ipcRenderer.send('win:minimize'),
  maximize: () => ipcRenderer.send('win:maximize'),
  close: () => ipcRenderer.send('win:close'),
  showWindow: () => ipcRenderer.invoke('win:show'),
  pin: (value) => ipcRenderer.invoke('win:pin', value),
  compact: (value, opts) => ipcRenderer.invoke('win:compact', value, opts),
  capsule: (value) => ipcRenderer.invoke('win:capsule', value),
  capsuleState: () => ipcRenderer.invoke('win:capsule-state'),
  setMiniSettings: (opts) => ipcRenderer.invoke('win:mini-settings', opts),
  setHotkeys: (map) => ipcRenderer.invoke('hotkeys:set', map),
  suspendHotkeys: () => ipcRenderer.invoke('hotkeys:suspend'),
  onHotkeyCompact: (cb) => ipcRenderer.on('hotkey:compact', () => cb()),
  onCompactSet: (cb) => ipcRenderer.on('compact:set', (_e, value) => cb(Boolean(value))),
  dataUpdate: () => ipcRenderer.invoke('data:update'),
  dataUpdateLaws: () => ipcRenderer.invoke('data:update-laws'),
  dataCheck: () => ipcRenderer.invoke('data:check'),
  dataState: () => ipcRenderer.invoke('data:state'),
  onDataEvent: (cb) => ipcRenderer.on('data:event', (_e, data) => cb(data)),
  onDataProgress: (cb) => ipcRenderer.on('data:progress', (_e, data) => cb(data)),
  open: (url) => ipcRenderer.invoke('app:open', url),
  notify: (title, body) => ipcRenderer.invoke('app:notify', { title, body }),
  appInfo: () => ipcRenderer.invoke('app:info'),
  whatsNew: () => ipcRenderer.invoke('app:whats-new'),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  downloadUpdate: () => ipcRenderer.invoke('app:download-update'),
  installUpdate: () => ipcRenderer.invoke('app:install-update'),
  updateState: () => ipcRenderer.invoke('app:update-state'),
  openReleases: () => ipcRenderer.invoke('app:open-releases'),
  updateCacheInfo: () => ipcRenderer.invoke('app:update-cache'),
  clearUpdateCache: () => ipcRenderer.invoke('app:clear-update-cache'),
  onUpdate: (cb) => ipcRenderer.on('update:event', (_e, data) => cb(data)),
  openUpdate: (url) => ipcRenderer.invoke('app:open-update', url),
  onWindowState: (cb) => ipcRenderer.on('win:state', (_e, data) => cb(data)),
  onHotkeyVoice: (cb) => ipcRenderer.on('hotkey:voice', () => cb()),
  voiceStatus: () => ipcRenderer.invoke('voice:status'),
  voiceSetup: (options) => ipcRenderer.invoke('voice:setup', options),
  onVoiceProgress: (cb) => ipcRenderer.on('voice:progress', (_e, data) => cb(data)),
  transcribe: (payload) => ipcRenderer.invoke('voice:transcribe', payload),
  cancelTranscribe: () => ipcRenderer.invoke('voice:cancel'),
  telegramRequest: (req) => ipcRenderer.invoke('telegram:request', req),
  saveShare: (payload) => ipcRenderer.invoke('app:save-share', payload),
  copyText: (text) => ipcRenderer.invoke('app:copy-text', text),
  discordSet: (options) => ipcRenderer.invoke('discord:set', options),
  discordState: () => ipcRenderer.invoke('discord:state'),
  discordActivity: (data) => ipcRenderer.invoke('discord:activity', data),
  onDiscordEvent: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_e, data) => { try { cb(data); } catch {} };
    ipcRenderer.on('discord:event', listener);
    return () => ipcRenderer.removeListener('discord:event', listener);
  },
  semanticStatus: () => ipcRenderer.invoke('semantic:status'),
  semanticSearch: (query, opts) => ipcRenderer.invoke('semantic:search', query, opts),
  semanticRefresh: () => ipcRenderer.invoke('semantic:refresh'),
});
