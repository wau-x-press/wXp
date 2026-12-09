/* Bridge between the wXp screens and the desktop shell. Only these functions are reachable from the page. */
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('wxpDesktop', {
  isDesktop: true,
  platform: process.platform,
  info: () => call('app:info'),
  switchChannel: (to) => call('app:switch-channel', to),
  openExternal: (url) => call('app:open-external', url),
  workspace: { get: () => call('ws:get'), choose: () => call('ws:choose'), forget: () => call('ws:forget') },
  fs: {
    stat: (p) => call('fs:stat', p), list: (p) => call('fs:list', p), read: (p) => call('fs:read', p),
    write: (p, data) => call('fs:write', p, data), mkdir: (p) => call('fs:mkdir', p), remove: (p, recursive) => call('fs:remove', p, recursive),
    pickFolder: () => call('fs:pick-folder'),
  },
  onFlushRequest: (cb) => { ipcRenderer.on('app:flush', async () => { try { await cb(); } finally { ipcRenderer.send('app:flushed'); } }); },
  printToPDF: (opts) => call('pdf:print', opts),
  updater: {
    status: () => call('update:status'), check: () => call('update:check'), install: () => call('update:install'),
    onStatus: (cb) => { const h = (_e, s) => cb(s); ipcRenderer.on('update:status', h); return () => ipcRenderer.removeListener('update:status', h); },
  },
});
