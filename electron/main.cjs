/**
 * wXp desktop shell (Windows .exe).
 *
 * The app is the SAME build as the web app (dist/), served from a fixed custom address, wxp://app/.
 * A fixed address matters: the browser engine files your data (IndexedDB) and the service worker under it,
 * so the address must never change between versions or your estimates would "disappear".
 *
 * What this file adds on top of the web app:
 *   - native "choose folder" dialog and real file access for the wXp folder (src/platform/nodeFs.ts talks to it)
 *   - real Chromium PDF printing (selectable text, small files) behind renderHtmlToPdf
 *   - auto-update from GitHub Releases (installer) or a "new version" notice (portable zip)
 */
const { app, BrowserWindow, protocol, ipcMain, dialog, shell, Menu, net, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { makeFsOps } = require('./fsops.cjs');

if (process.env.WXP_USER_DATA) app.setPath('userData', process.env.WXP_USER_DATA); // tests only
app.setName('wXp');

const DIST = path.join(__dirname, '..', 'dist');
const ORIGIN_HOST = 'app';
const release = (() => { try { return require('./release.json'); } catch { return {}; } })();
const repoConfigured = !!release.owner && !!release.repo && !/YOUR-GITHUB/i.test(release.owner);

protocol.registerSchemesAsPrivileged([{
  scheme: 'wxp',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, allowServiceWorkers: true },
}]);

/* ── small settings file (folder choice, window size) ── */
const cfgPath = () => path.join(app.getPath('userData'), 'wxp-desktop.json');
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch { return {}; } };
const writeCfg = (patch) => { try { fs.mkdirSync(path.dirname(cfgPath()), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify({ ...readCfg(), ...patch }, null, 1)); } catch { /* ignore */ } };

/* ── folders the screens may touch: the wXp folder, plus a drawings folder picked this session ── */
const sessionRoots = new Set();
const fsOps = makeFsOps(() => [readCfg().workspace, ...sessionRoots].filter(Boolean));

/* ── custom protocol: serves dist/ ── */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.map': 'application/json', '.ico': 'image/x-icon',
};
const printPages = new Map(); // id -> html for the hidden PDF window

async function serve(req) {
  const u = new URL(req.url);
  if (u.host !== ORIGIN_HOST) return new Response('Not found', { status: 404 });
  const pn = decodeURIComponent(u.pathname);
  if (pn.startsWith('/__print/')) {
    const html = printPages.get(pn.slice('/__print/'.length));
    return html ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }) : new Response('Gone', { status: 404 });
  }
  const file = path.normalize(path.join(DIST, pn === '/' ? 'index.html' : pn));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('Forbidden', { status: 403 });
  try {
    const r = await net.fetch(pathToFileURL(file).toString());
    if (!r.ok) return new Response('Not found', { status: 404 });
    const headers = new Headers({ 'content-type': MIME[path.extname(file).toLowerCase()] || r.headers.get('content-type') || 'application/octet-stream' });
    if (/sw\.js$/.test(file) || /index\.html$/.test(file)) headers.set('cache-control', 'no-cache');
    if (/sw\.js$/.test(file)) headers.set('service-worker-allowed', '/');
    return new Response(r.body, { status: 200, headers });
  } catch { return new Response('Not found', { status: 404 }); }
}

/* ── window ── */
let win = null;
function createWindow() {
  const b = readCfg().bounds || {};
  win = new BrowserWindow({
    width: b.width || 1440, height: b.height || 900, x: b.x, y: b.y, minWidth: 900, minHeight: 600,
    title: 'wXp', backgroundColor: '#ffffff', show: false, autoHideMenuBar: true,
    icon: path.join(DIST, 'icons', 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  if (b.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  let closeOk = false;
  win.on('close', (e) => {
    try { const m = win.isMaximized(); writeCfg({ bounds: { ...(m ? (readCfg().bounds || {}) : win.getBounds()), maximized: m } }); } catch { /* ignore */ }
    if (closeOk) return;
    // Closing (or an update restarting the app): let the screens write their last edit to IndexedDB first.
    e.preventDefault();
    const finish = () => { if (closeOk) return; closeOk = true; ipcMain.removeListener('app:flushed', finish); if (win && !win.isDestroyed()) win.close(); };
    ipcMain.once('app:flushed', finish);
    try { win.webContents.send('app:flush'); } catch { finish(); }
    setTimeout(finish, 3000);
  });
  win.on('closed', () => { win = null; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`wxp://${ORIGIN_HOST}/`)) { e.preventDefault(); openExternalSafe(url); } });
  // PDFs opened with window.open(blob:…) get their own viewer window; web links go to the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === '' || url === 'about:blank' || url.startsWith('blob:') || url.startsWith(`wxp://${ORIGIN_HOST}/`)) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 850, autoHideMenuBar: true, title: 'wXp', webPreferences: { sandbox: true, contextIsolation: true } } };
    }
    openExternalSafe(url); return { action: 'deny' };
  });
  win.loadURL(`wxp://${ORIGIN_HOST}/`);
}
function openExternalSafe(url) { if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) shell.openExternal(url); }

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit', label: 'Exit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
  ]));
}

/* ── IPC: folder + files ── */
const asPlain = (v) => v;
ipcMain.handle('app:info', () => ({ version: app.getVersion(), packaged: app.isPackaged, installed: isInstalled(), platform: process.platform, userData: app.getPath('userData') }));
ipcMain.handle('app:open-external', (_e, url) => { openExternalSafe(String(url)); return true; });
ipcMain.handle('ws:get', () => { const p = readCfg().workspace; return p && fs.existsSync(p) ? p : null; });
ipcMain.handle('ws:forget', () => { writeCfg({ workspace: null }); return true; });
ipcMain.handle('ws:choose', async () => {
  let picked = process.env.WXP_TEST_FOLDER || null;
  if (!picked) {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your wXp folder', buttonLabel: 'Use this folder', defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    picked = r.filePaths[0];
  }
  writeCfg({ workspace: picked });
  return picked;
});
ipcMain.handle('fs:pick-folder', async () => {
  let picked = process.env.WXP_TEST_DRAWINGS || null;
  if (!picked) {
    const r = await dialog.showOpenDialog(win, { title: 'Choose the folder with the drawings', buttonLabel: 'Use this folder', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    picked = r.filePaths[0];
  }
  sessionRoots.add(picked);
  return picked;
});
ipcMain.handle('fs:stat', (_e, p) => fsOps.stat(p));
ipcMain.handle('fs:list', (_e, p) => fsOps.list(p));
ipcMain.handle('fs:read', (_e, p) => fsOps.read(p));
ipcMain.handle('fs:write', (_e, p, data) => fsOps.write(p, data));
ipcMain.handle('fs:mkdir', (_e, p) => fsOps.mkdir(p));
ipcMain.handle('fs:remove', (_e, p, rec) => fsOps.remove(p, rec));

/* ── IPC: real PDF printing ── */
ipcMain.handle('pdf:print', async (_e, o) => {
  const id = crypto.randomUUID();
  printPages.set(id, String(o.html || ''));
  if (process.env.WXP_DEBUG_PRINT_DIR) { try { fs.writeFileSync(path.join(process.env.WXP_DEBUG_PRINT_DIR, id + '.html'), String(o.html || '')); } catch { /* debug only */ } }
  const w = new BrowserWindow({ show: false, width: 1100, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'wxp-print', backgroundThrottling: false } });
  try {
    await w.loadURL(`wxp://${ORIGIN_HOST}/__print/${id}`);
    await w.webContents.executeJavaScript(`(async () => {
      try { await document.fonts.ready; } catch (e) {}
      await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); })));
      await new Promise(r => setTimeout(r, 150));
      return true; })()`);
    const buf = await w.webContents.printToPDF({
      printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' },
      pageSize: { width: (o.widthMm || 210) / 25.4, height: (o.heightMm || 297) / 25.4 },
    });
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } finally { printPages.delete(id); if (!w.isDestroyed()) w.destroy(); }
});

/* ── Updates ── */
// Installed with the setup program: electron-updater downloads and installs. Portable zip: only tells you a new version exists.
const isInstalled = () => process.platform === 'win32' && fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall wXp.exe'));
let status = { state: 'idle', current: app.getVersion() };
const setStatus = (s) => { status = { current: app.getVersion(), ...s }; if (win && !win.isDestroyed()) win.webContents.send('update:status', status); return status; };
const newer = (a, b) => { const p = (v) => String(v).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0); const [x, y] = [p(a), p(b)]; for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
let autoUpdater = null;
function initUpdater() {
  if (!app.isPackaged || !repoConfigured || !isInstalled()) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.setFeedURL({ provider: 'github', owner: release.owner, repo: release.repo });
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => setStatus({ state: 'checking' }));
    autoUpdater.on('update-available', (i) => setStatus({ state: 'downloading', version: i.version, percent: 0 }));
    autoUpdater.on('download-progress', (p) => setStatus({ state: 'downloading', version: status.version, percent: Math.round(p.percent || 0) }));
    autoUpdater.on('update-not-available', () => setStatus({ state: 'uptodate' }));
    autoUpdater.on('update-downloaded', (i) => setStatus({ state: 'ready', version: i.version }));
    autoUpdater.on('error', (e) => setStatus({ state: 'error', message: String((e && e.message) || e).slice(0, 200) }));
  } catch (e) { autoUpdater = null; }
}
async function checkUpdates() {
  if (!app.isPackaged) return setStatus({ state: 'unsupported', message: 'Updates work in the installed app.' });
  if (!repoConfigured) return setStatus({ state: 'unsupported', message: 'No GitHub repository set up yet (electron/release.json).' });
  if (status.state === 'ready' || status.state === 'downloading') return status;
  if (autoUpdater) { try { await autoUpdater.checkForUpdates(); } catch (e) { setStatus({ state: 'error', message: String(e.message || e).slice(0, 200) }); } return status; }
  // portable zip: ask GitHub which version is newest
  try {
    setStatus({ state: 'checking' });
    const r = await net.fetch(`https://api.github.com/repos/${release.owner}/${release.repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'wXp' } });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const j = await r.json();
    return newer(j.tag_name, app.getVersion()) ? setStatus({ state: 'manual', version: String(j.tag_name).replace(/^v/, ''), url: j.html_url }) : setStatus({ state: 'uptodate' });
  } catch (e) { return setStatus({ state: 'error', message: String(e.message || e).slice(0, 200) }); }
}
ipcMain.handle('update:status', () => status);
ipcMain.handle('update:check', () => checkUpdates());
ipcMain.handle('update:install', () => { if (autoUpdater && status.state === 'ready') { autoUpdater.quitAndInstall(false, true); return true; } if (status.url) openExternalSafe(status.url); return false; });

/* ── start ── */
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('wxp', serve);
    session.fromPartition('wxp-print').protocol.handle('wxp', serve);
    buildMenu(); createWindow(); initUpdater();
    if (app.isPackaged) { setTimeout(checkUpdates, 15000); setInterval(checkUpdates, 4 * 3600 * 1000); }
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
