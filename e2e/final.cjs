// Drawing + folder + split view + offline checks against the current build
const { chromium } = require('playwright'); const fs = require('fs');
const [,, backup, drawDir, out] = process.argv; const URL_ = 'http://127.0.0.1:4174/';
const inject = page => page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const db = await new Promise(r => { const q = indexedDB.open('wxp'); q.onsuccess = () => r(q.result); });
  await new Promise(r => { const tx = db.transaction('snapshots', 'readwrite'); tx.objectStore('snapshots').put(root, 'workspace-folder'); tx.oncomplete = r; }); });
const tree = page => page.evaluate(async () => { const o = []; const w = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') { o.push(p + n + '/'); await w(h, p + n + '/'); } else o.push(p + n); } }; await w(await navigator.storage.getDirectory(), ''); return o; });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1700, height: 1000 }, acceptDownloads: true }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('popup', p => console.log('popup opened (print tab):', p.url().slice(0, 30)));
  await page.goto(URL_); await require('./unlock.cjs')(page); await page.waitForTimeout(2500);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  await inject(page);
  // link drawings with copy into folder
  await page.getByText('Drawings', { exact: true }).first().click(); await page.waitForTimeout(600); await page.getByText('Drawing Register', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Link from folder/ }).click(); await page.waitForTimeout(800);
  await page.locator('[role=dialog] input[type=file]').setInputFiles(fs.readdirSync(drawDir).map(f => drawDir + '/' + f)); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /^Link \d+ file/ }).click(); await page.waitForTimeout(6000);
  console.log('tree after linking:', (await tree(page)).filter(x => /Drawings/.test(x)).length, 'drawing files copied into Projects/…/Drawings');
  // backup then check files folder stores drawings once
  await page.getByText('Backup', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Backup to wXp folder/ }).click(); await page.waitForTimeout(800);
  const c = page.getByRole('button', { name: /^(Back ?up|Yes|Continue|Confirm)/i }); if (await c.count()) await c.last().click(); await page.waitForTimeout(6000);
  const t = await tree(page); console.log('Backups/Files entries:', t.filter(x => x.startsWith('Backups/Files/')).length, '| top:', t.filter(x => x.split('/').length <= 2).join(', '));
  // split view print buttons
  await page.getByText('Estimate', { exact: true }).first().click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Split View/ }).first().click(); await page.waitForTimeout(2500);
  console.log('split buttons:', await page.getByRole('button', { name: /^PDF$|^Print$/ }).allInnerTexts());
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: /^PDF$/ }).first().click()]);
  await dl.saveAs(out + '/split.pdf'); console.log('split PDF', dl.suggestedFilename());
  console.log('ERRORS', errs);
  await b.close();
})();
