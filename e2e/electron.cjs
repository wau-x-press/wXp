// Windows-app test: launches the real Electron shell with the real dist/ build.
//   npm run build && xvfb-run -a node e2e/electron.cjs <outdir>
const { _electron: electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-e2e-'));
fs.mkdirSync(out, { recursive: true });
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-ud-'));
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-folder-'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const launch = () => electron.launch({ executablePath: process.env.WXP_EXE || require(path.join(__dirname, '..', 'node_modules', 'electron')), args: process.env.WXP_EXE ? ['--no-sandbox'] : ['.', '--no-sandbox'], cwd: path.join(__dirname, '..'), env: { ...process.env, WXP_USER_DATA: userData, WXP_TEST_FOLDER: folder } });

(async () => {
  let app = await launch(); let page = await app.firstWindow();
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await page.waitForLoadState('domcontentloaded'); await require('./unlock.cjs')(page); await page.waitForTimeout(4000);
  ok(await page.evaluate(() => location.origin) === 'wxp://app', 'fixed origin wxp://app');
  ok(await page.evaluate(() => !!window.wxpDesktop), 'desktop bridge present');
  ok((await page.locator('body').innerText()).length > 50, 'app rendered');
  await page.screenshot({ path: out + '/electron-1.png' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).then(() => ok(true, 'service worker controls the page'), () => ok(false, 'service worker controls the page'));

  // file store through the service worker
  const id = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('wxp'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const id = 'e2eprobe123';
    await new Promise((res, rej) => { const tx = db.transaction(['files', 'kv'], 'readwrite'); tx.objectStore('files').put({ blob: new Blob(['hello wxp'], { type: 'text/plain' }), name: 'p.txt', type: 'text/plain', size: 9 }, id); tx.objectStore('kv').put('persist-me', 'e2e-probe'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return id;
  });
  ok(await page.evaluate(async (i) => (await (await fetch('wxp-files/' + i)).text()), id) === 'hello wxp', 'wxp-files/<id> served from IndexedDB');

  // folder + files
  const ws = await page.evaluate(() => window.wxpDesktop.workspace.choose());
  ok(ws === folder, 'native folder choice stored');
  const r = await page.evaluate(async (f) => {
    const d = window.wxpDesktop; const sep = f.includes('\\') ? '\\' : '/';
    await d.fs.mkdir(f + sep + 'Projects' + sep + 'A' + sep + 'Drawings');
    await d.fs.write(f + sep + 'Projects' + sep + 'A' + sep + 'Drawings' + sep + 'x.bin', new Uint8Array([1, 2, 3]));
    const l = await d.fs.list(f + sep + 'Projects' + sep + 'A' + sep + 'Drawings');
    const back = await d.fs.read(f + sep + 'Projects' + sep + 'A' + sep + 'Drawings' + sep + 'x.bin');
    let outside = 'allowed'; try { await d.fs.read('/etc/passwd'); } catch (e) { outside = 'blocked'; }
    let dots = 'allowed'; try { await d.fs.read(f + sep + '..' + sep + '..' + sep + 'etc' + sep + 'passwd'); } catch (e) { dots = 'blocked'; }
    return { l, back: [...back.data], outside, dots };
  }, folder);
  ok(r.l.length === 1 && r.l[0].name === 'x.bin' && r.back.join() === '1,2,3', 'write/list/read inside the wXp folder');
  ok(r.outside === 'blocked' && r.dots === 'blocked', 'paths outside the folder are refused');
  ok(fs.existsSync(path.join(folder, 'Projects', 'A', 'Drawings', 'x.bin')), 'file really exists on disk');

  // real PDF printing: 2 A4 sheets, text must stay text
  const html = `<!doctype html><html><head><style>@page{size:210mm 297mm;margin:0}body{margin:0}</style></head><body>
    <div data-sheet="a" style="width:210mm;height:297mm;page-break-after:always;overflow:hidden"><h1>Sheet one HELLO-WXP</h1></div>
    <div data-sheet="b" style="width:210mm;height:297mm;overflow:hidden"><h1>Sheet two</h1></div></body></html>`;
  const pdf = await page.evaluate((h) => window.wxpDesktop.printToPDF({ html: h, widthMm: 210, heightMm: 297 }).then(b => [...b]), html);
  const buf = Buffer.from(pdf); const txt = buf.toString('latin1');
  ok(txt.startsWith('%PDF'), 'printToPDF returns a PDF (' + buf.length + ' bytes)');
  ok((txt.match(/\/Type\s*\/Page[^s]/g) || []).length === 2, 'two sheets -> two pages');
  fs.writeFileSync(out + '/electron-print.pdf', buf);

  const up = await page.evaluate(() => window.wxpDesktop.updater.check());
  ok(up.state === 'unsupported', 'updater is "unsupported" when not installed (' + up.state + ')');
  ok(!errs.filter(e => !/favicon|Failed to load resource/.test(e)).length, 'no console errors ' + JSON.stringify(errs.slice(0, 3)));

  // restart: data and folder survive
  await app.close();
  app = await launch(); page = await app.firstWindow(); await page.waitForLoadState('domcontentloaded'); await require('./unlock.cjs')(page); await page.waitForTimeout(4000);
  const again = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('wxp'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const v = await new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get('e2e-probe'); q.onsuccess = () => res(q.result); });
    return { v, ws: await window.wxpDesktop.workspace.get(), file: await (await fetch('wxp-files/e2eprobe123')).text().catch(() => 'ERR') };
  });
  ok(again.v === 'persist-me', 'IndexedDB data survives a restart');
  ok(again.ws === folder, 'wXp folder choice survives a restart');
  ok(again.file === 'hello wxp', 'stored file still served after restart');
  await page.screenshot({ path: out + '/electron-2.png' });
  await app.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
