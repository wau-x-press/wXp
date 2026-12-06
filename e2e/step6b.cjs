const { chromium } = require('playwright');
const [,, exported] = process.argv;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1700, height: 1000 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(exported); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3500);
  console.log('toasts:', (await page.locator('[data-sonner-toast]').allInnerTexts()).join(' / ').replace(/\n/g, ' ').slice(0, 300));
  await page.getByText('File', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Open Projects/ }).click(); await page.waitForTimeout(1500);
  const txt = await page.locator('[role=dialog]').first().innerText(); console.log('projects dialog:', txt.replace(/\n+/g, ' | ').slice(0, 400));
  const counts = await page.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('wxp'); q.onsuccess = () => r(q.result); }); return await new Promise(r => { const tx = db.transaction('kv'); const g = tx.objectStore('kv').getAll(); g.onsuccess = () => r(g.result.length); }); });
  console.log('kv rows', counts, 'errors', errs);
  await b.close();
})();
