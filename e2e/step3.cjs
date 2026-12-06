const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1700, height: 1000 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  const grand = async () => (await page.locator('text=/Grand Total/').first().locator('xpath=..').innerText()).replace(/\s+/g, ' ');
  console.log('grand before:', await grand());
  // click category "D. Roofing Works" then Add Item
  await page.getByText('Add Item', { exact: true }).first().click(); await page.waitForTimeout(800);
  await page.screenshot({ path: out + '/s3-01-additem.png' });
  await page.keyboard.type('Test purlin 100x50'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  const row = page.locator('div,tr').filter({ hasText: /^5\.27/ }).last();
  console.log('row inputs:', await page.locator('input:visible').evaluateAll(els => els.slice(-8).map(e => (e.placeholder || e.value || e.type) + '|' + (e.getAttribute('aria-label') || ''))));
  await page.screenshot({ path: out + '/s3-02-typed.png' });
  console.log('dialogs:', await page.locator('[role=dialog]').count());
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await b.close();
})();
