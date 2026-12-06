const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1700, height: 1000 }, acceptDownloads: true }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  // fake "picked" folder: OPFS root, stored exactly where chooseWorkspace stores it
  const injected = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const db = await new Promise((res, rej) => { const r = indexedDB.open('wxp'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const tx = db.transaction('snapshots', 'readwrite'); tx.objectStore('snapshots').put(root, 'workspace-folder'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return 'ok';
  });
  console.log('inject', injected);
  await page.getByRole('button', { name: /Final Package/ }).first().click(); await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /download & save to project folder/ }).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/ws-1.png' });
  const dlg = await page.locator('[role=alertdialog]').innerText().catch(() => 'no dialog'); console.log('dialog:', dlg.replace(/\n+/g, ' | '));
  await page.getByRole('button', { name: /Save to project folder|Replace/ }).click();
  await page.waitForTimeout(25000);
  console.log('toasts:', (await page.locator('[data-sonner-toast]').allInnerTexts()).join(' / '));
  const tree = await page.evaluate(async () => { const out = []; const walk = async (d, p) => { for await (const [n, h] of d.entries()) { out.push(p + n + (h.kind === 'directory' ? '/' : '')); if (h.kind === 'directory') await walk(h, p + n + '/'); } }; await walk(await navigator.storage.getDirectory(), ''); return out; });
  console.log('tree:', tree);
  console.log('ERRORS:', [...new Set(errs)].join('\n'));
  await b.close();
})();
