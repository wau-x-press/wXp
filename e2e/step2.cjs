const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  // rescue dialog
  await page.getByText('File', { exact: true }).first().click(); await page.getByText('Save Zite images into wXp').click(); await page.waitForTimeout(500);
  console.log('rescue dialog text:', (await page.locator('[role=dialog]').innerText()).replace(/\n+/g, ' | ').slice(0, 300));
  await page.screenshot({ path: out + '/s2-01-rescue.png' }); await page.keyboard.press('Escape');
  // prices side panel
  await page.getByText('PRICES').first().click().catch(() => console.log('no PRICES tab')); await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/s2-02-prices.png' });
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await b.close();
})();
