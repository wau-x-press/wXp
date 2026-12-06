const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
const inject = page => page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const db = await new Promise(r => { const q = indexedDB.open('wxp'); q.onsuccess = () => r(q.result); });
  await new Promise(r => { const tx = db.transaction('snapshots', 'readwrite'); tx.objectStore('snapshots').put(root, 'workspace-folder'); tx.oncomplete = r; }); });
const toasts = async page => (await page.locator('[data-sonner-toast]').allInnerTexts()).map(s => s.replace(/\n/g, ' ').slice(0, 160)).join(' / ');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1700, height: 1000 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:4174/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  // 1. no folder: Backup should open the folder window, not fail silently
  await page.getByText('Backup', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Backup to wXp folder/ }).click(); await page.waitForTimeout(800);
  let c = page.getByRole('button', { name: /^(Back ?up|Yes|Continue|Confirm)/i }); if (await c.count()) await c.last().click(); await page.waitForTimeout(1500);
  console.log('1 no-folder:', await toasts(page), '| dialog:', (await page.locator('[role=dialog]').first().innerText().catch(() => 'none')).slice(0, 60).replace(/\n/g, ' '));
  await page.keyboard.press('Escape'); await inject(page); await page.waitForTimeout(500);
  // 2. status dot
  await page.getByRole('button', { name: /wXp folder/ }).first().click(); await page.waitForTimeout(1500); console.log('2 dot:', await toasts(page));
  // 3. backup twice (second skipped)
  for (const n of [1, 2]) { await page.getByText('Backup', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Backup to wXp folder/ }).click(); await page.waitForTimeout(800);
    c = page.getByRole('button', { name: /^(Back ?up|Yes|Continue|Confirm)/i }); if (await c.count()) await c.last().click(); await page.waitForTimeout(4500); console.log('3.' + n + ' backup:', await toasts(page)); await page.waitForTimeout(500); }
  // 4. archives
  await page.getByText('Backup', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Archives/ }).click(); await page.waitForTimeout(2000);
  console.log('4 archives:', (await page.locator('[role=dialog]').first().innerText().catch(() => 'none')).replace(/\n+/g, ' | ').slice(0, 250)); await page.keyboard.press('Escape');
  // 5. restore
  await page.getByText('Backup', { exact: true }).first().click(); await page.getByRole('menuitem', { name: /Restore from wXp folder/ }).click(); await page.waitForTimeout(800);
  c = page.getByRole('button', { name: /^(Restore|Yes|Continue|Confirm)/i }); if (await c.count()) await c.last().click(); await page.waitForTimeout(4500);
  console.log('5 restore:', await toasts(page));
  console.log('ERRORS', errs);
  await b.close();
})();
