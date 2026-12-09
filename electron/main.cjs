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
 *   - Beta mode (File ▸ Switch to wXp Beta): the same .exe restarts with the newest test version, downloaded
 *     from the 'beta' pre-release (scripts/pack-beta.cjs). Beta runs in its own storage partition
 *     (persist:wxp-beta, database 'wxp-beta') with its own wXp folder, so it never reads or changes the
 *     normal app's data, and the normal app never touches the beta's.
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
/* ── beta mode: chosen at start-up from the settings file ── */
const BETA_PARTITION = 'persist:wxp-beta';
const betaDir = () => path.join(app.getPath('userData'), 'beta-app');
const betaNext = () => path.join(app.getPath('userData'), 'beta-app.next');
const betaBuild = (dir = betaDir()) => { try { return fs.readFileSync(path.join(dir, 'build.txt'), 'utf8').trim(); } catch { return ''; } };
let BETA = false;
let ROOT = DIST;
const wsKey = () => (BETA ? 'betaWorkspace' : 'workspace');
const otherWsKey = () => (BETA ? 'workspace' : 'betaWorkspace');
const fsOps = makeFsOps(() => [readCfg()[wsKey()], ...sessionRoots].filter(Boolean));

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
  const file = path.normalize(path.join(ROOT, pn === '/' ? 'index.html' : pn));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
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
    title: BETA ? 'wXp Beta (test copy)' : 'wXp', backgroundColor: '#ffffff', show: false, autoHideMenuBar: true,
    icon: path.join(DIST, 'icons', BETA ? 'icon-beta-512.png' : 'icon-512.png'),
    webPreferences: { ...(BETA ? { partition: BETA_PARTITION } : {}), preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  if (b.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  if (BETA) win.on('page-title-updated', (e) => e.preventDefault()); // keep "wXp Beta" in the title bar and taskbar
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
    { label: 'File', submenu: [{ label: BETA ? 'Back to normal wXp' : 'Switch to wXp Beta (test copy)', click: () => switchChannel(BETA ? 'stable' : 'beta') }, { type: 'separator' }, { role: 'quit', label: 'Exit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
  ]));
}

/* ── IPC: folder + files ── */
const asPlain = (v) => v;
ipcMain.handle('app:info', () => ({ channel: BETA ? 'beta' : 'stable', betaBuild: BETA ? betaBuild() : '', version: app.getVersion(), packaged: app.isPackaged, installed: isInstalled(), platform: process.platform, userData: app.getPath('userData') }));
ipcMain.handle('app:open-external', (_e, url) => { openExternalSafe(String(url)); return true; });
ipcMain.handle('ws:get', () => { const p = readCfg()[wsKey()]; return p && fs.existsSync(p) ? p : null; });
ipcMain.handle('ws:forget', () => { writeCfg({ [wsKey()]: null }); return true; });
ipcMain.handle('ws:choose', async () => {
  let picked = process.env.WXP_TEST_FOLDER || null;
  if (!picked) {
    const r = await dialog.showOpenDialog(win, { title: BETA ? 'Choose a folder for wXp Beta (not your normal wXp folder)' : 'Choose your wXp folder', buttonLabel: 'Use this folder', defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    picked = r.filePaths[0];
  }
  // Normal and beta never share a wXp folder, so neither can write over the other's files.
  const other = readCfg()[otherWsKey()];
  const norm = (p) => path.resolve(p).toLowerCase() + path.sep;
  if (other && (norm(picked).startsWith(norm(other)) || norm(other).startsWith(norm(picked)))) {
    if (!process.env.WXP_TEST_FOLDER) await dialog.showMessageBox(win, { type: 'warning', title: 'wXp', message: `${BETA ? 'Your normal wXp' : 'wXp Beta'} already uses this folder.`, detail: 'Pick a different folder so normal and beta keep their files apart.' });
    return null;
  }
  writeCfg({ [wsKey()]: picked });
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
  if (BETA || !app.isPackaged || !repoConfigured || !isInstalled()) return; // in beta mode, updates mean newer betas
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
  if (BETA) return checkBeta();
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
/* ── beta: download, switch, update ── */
// The 'beta' pre-release (beta-app.yml) holds wxp-beta-app.json.gz (every file of the beta web build) and says
// "build <sha>" in its notes. WXP_BETA_BUNDLE=<local .json.gz> replaces the download (tests).
async function betaRelease() {
  if (process.env.WXP_BETA_BUNDLE) return { build: JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(process.env.WXP_BETA_BUNDLE))).build, url: null };
  if (!repoConfigured) throw new Error('No GitHub repository set up yet (electron/release.json).');
  const r = await net.fetch(`https://api.github.com/repos/${release.owner}/${release.repo}/releases/tags/beta`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'wXp' } });
  if (r.status === 404) throw new Error('There is no beta version on GitHub yet.');
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const j = await r.json();
  const asset = (j.assets || []).find(a => a.name === 'wxp-beta-app.json.gz');
  if (!asset) throw new Error('The beta on GitHub is still being built. Try again in a few minutes.');
  return { build: (String(j.body || '').match(/build ([0-9a-f]{7,40})/) || [])[1] || String(asset.updated_at), url: asset.browser_download_url };
}
async function downloadBeta(rel, dest) {
  const buf = rel.url ? Buffer.from(await (await net.fetch(rel.url)).arrayBuffer()) : fs.readFileSync(process.env.WXP_BETA_BUNDLE);
  const bundle = JSON.parse(require('node:zlib').gunzipSync(buf));
  if (!bundle || !bundle.files || !bundle.files['index.html']) throw new Error('The beta download was incomplete. Try again.');
  fs.rmSync(dest, { recursive: true, force: true });
  for (const [rel2, b64] of Object.entries(bundle.files)) {
    const f = path.normalize(path.join(dest, rel2));
    if (!f.startsWith(dest + path.sep)) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync(path.join(dest, 'build.txt'), String(rel.build || bundle.build)); // written last: marks a complete download
}
function restart() { app.relaunch(); if (win && !win.isDestroyed()) win.close(); else app.quit(); }
async function switchChannel(to) {
  const toBeta = to === 'beta';
  if (toBeta === BETA) return { ok: true };
  const c = await dialog.showMessageBox(win, {
    type: 'question', buttons: [toBeta ? 'Switch to Beta' : 'Back to normal wXp', 'Cancel'], defaultId: 0, cancelId: 1, title: 'wXp',
    message: toBeta ? 'Switch to wXp Beta (the test version)?' : 'Go back to your normal wXp?',
    detail: toBeta ? 'wXp restarts with the newest test version. The beta keeps its own projects, database and wXp folder: your real wXp data is not touched. Switch back any time from File.' : 'wXp restarts with your normal version and your real projects. The beta\'s test data stays in the beta for next time.',
  });
  if (c.response !== 0) return { ok: false, cancelled: true };
  if (toBeta && !betaBuild()) {
    try { setStatus({ state: 'downloading', version: 'Beta', percent: 0 }); await downloadBeta(await betaRelease(), betaDir()); setStatus({ state: 'idle' }); }
    catch (e) { setStatus({ state: 'idle' }); const message = String((e && e.message) || e).slice(0, 200); await dialog.showMessageBox(win, { type: 'error', title: 'wXp', message: 'Could not download the beta.', detail: message }); return { ok: false, message }; }
  }
  writeCfg({ channel: toBeta ? 'beta' : 'stable' });
  restart();
  return { ok: true };
}
async function checkBeta() {
  if (status.state === 'ready') return status;
  try {
    setStatus({ state: 'checking' });
    const rel = await betaRelease();
    if (!rel.build || rel.build.slice(0, 7) === betaBuild().slice(0, 7)) return setStatus({ state: 'uptodate' });
    setStatus({ state: 'downloading', version: `Beta ${rel.build.slice(0, 7)}`, percent: 0 });
    await downloadBeta(rel, betaNext());
    return setStatus({ state: 'ready', version: `Beta ${rel.build.slice(0, 7)}` });
  } catch (e) { return setStatus({ state: 'error', message: String((e && e.message) || e).slice(0, 200) }); }
}
ipcMain.handle('app:switch-channel', (_e, to) => switchChannel(String(to)));
ipcMain.handle('update:status', () => status);
ipcMain.handle('update:check', () => checkUpdates());
ipcMain.handle('update:install', () => {
  if (BETA && status.state === 'ready') { restart(); return true; } if (autoUpdater && status.state === 'ready') { autoUpdater.quitAndInstall(false, true); return true; } if (status.url) openExternalSafe(status.url); return false; });

/* ── start ── */
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    // A newer beta finished downloading last time: put it in place before anything is served.
    if (betaBuild(betaNext())) { try { fs.rmSync(betaDir(), { recursive: true, force: true }); fs.renameSync(betaNext(), betaDir()); } catch { /* keep the old beta */ } }
    BETA = readCfg().channel === 'beta' && !!betaBuild();
    ROOT = BETA ? betaDir() : DIST;
    protocol.handle('wxp', serve);
    session.fromPartition('wxp-print').protocol.handle('wxp', serve);
    if (BETA) session.fromPartition(BETA_PARTITION).protocol.handle('wxp', serve);
    buildMenu(); createWindow(); initUpdater();
    if (app.isPackaged || BETA) { setTimeout(checkUpdates, 15000); setInterval(checkUpdates, 4 * 3600 * 1000); }
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
