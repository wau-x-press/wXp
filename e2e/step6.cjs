const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
const tree = page => page.evaluate(async () => { const o = []; const w = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') { o.push(p + n + '/'); await w(h, p + n + '/'); } else o.push(p + n + ' (' + (await h.getFile()).size + ')'); } }; await w(await navigator.storage.getDirectory(), ''); return o; });
const inject = page => page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const db = await new Promise(r => { const q = indexedDB.open('wxp'); q.onsuccess = () => r(q.result); });
  await new Promise(r => { const tx = db.transaction('snapshots', 'readwrite'); tx.objectStore('snapshots').put(root, 'workspace-folder'); tx.oncomplete = r; }); });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1700, height: 1000 }, acceptDownloads: true }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  await inject(page);
  await page.getByText('Drive', { exact: true }).first().click(); await page.waitForTimeout(600);
  console.log('Drive menu:', (await page.locator('[role=menuitem]').allInnerTexts()).join(' | '));
  await page.getByRole('menuitem', { name: /Back ?up/i }).first().click(); await page.waitForTimeout(1200);
  const conf = page.getByRole('button', { name: /^(Back ?up|Yes|Continue|Confirm)/i }); if (await conf.count()) await conf.last().click();
  await page.waitForTimeout(4000);
  console.log('toasts1:', (await page.locator('[data-sonner-toast]').allInnerTexts()).join(' / ').replace(/\n/g, ' '));
  console.log(JSON.stringify(await tree(page), null, 1));
  // JSON export -> Exports
  await page.getByText('File', { exact: true }).first().click(); await page.waitForTimeout(500);
  console.log('File menu:', (await page.locator('[role=menuitem]').allInnerTexts()).join(' | '));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('menuitem', { name: /^Export/ }).first().click()]);
  await dl.saveAs(out + '/export.json'); console.log('exported', dl.suggestedFilename());
  await page.waitForTimeout(2500);
  console.log('tree after export:', (await tree(page)).filter(x => /Exports/.test(x)));
  console.log('ERRORS:', [...new Set(errs)]);
  await b.close();
})();
