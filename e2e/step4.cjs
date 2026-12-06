const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1700, height: 1000 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  // 1. Final List
  await page.getByRole('button', { name: /Final List\s+K/ }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/s4-01-finallist.png' });
  const dlg = page.locator('[role=dialog]').first();
  console.log('Final List dialog open:', await dlg.count() > 0, '| shows 51,578.41:', (await page.content()).includes('51,578.41'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  // 2. Build version
  await page.getByRole('button', { name: /Build version/ }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/s4-02-buildversion.png' });
  console.log('Build dialog text:', (await page.locator('[role=dialog]').first().innerText().catch(() => 'none')).replace(/\n+/g, ' | ').slice(0, 400));
  console.log('ERRORS:', errs.length ? [...new Set(errs)].join('\n') : 'none');
  await b.close();
})();
