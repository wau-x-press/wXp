const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1700, height: 1000 } })).newPage();
  await page.goto('http://127.0.0.1:4173/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(process.argv[2]); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  const order = () => page.locator('tr[data-item-id]').evaluateAll(r => r.map(x => x.getAttribute('data-item-id')));
  const total = await page.locator('tr[data-item-id]').count();
  const grabbable = await page.locator('tr[data-item-id] td.cursor-grab').count();
  console.log('rows:', total, 'draggable (unlocked) rows:', grabbable);
  // unlock the first three locked rows by clicking their lock buttons
  for (let k = 0; k < 3; k++) { const lock = page.locator('tr[data-item-id] button:has(svg.lucide-lock)').first(); if (await lock.count()) { await lock.click(); await page.waitForTimeout(300); } }
  console.log('draggable after unlocking 3:', await page.locator('tr[data-item-id] td.cursor-grab').count());
  const before = await order();
  var handles = page.locator('tr[data-item-id] td.cursor-grab');
  if ((await handles.count()) >= 2) {
    const a = await handles.nth(0).boundingBox(), c = await handles.nth(1).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 5 });
    await page.mouse.move(c.x + c.width / 2, c.y + c.height + 10, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(600);
    const after = await order(); console.log('order changed after dragging row 1 below row 2:', JSON.stringify(before) !== JSON.stringify(after));
  }
  await b.close();
})();
