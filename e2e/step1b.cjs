// File store + service worker + update banner checks.
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const URL = 'http://127.0.0.1:4173/'; const out = process.argv[2];
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage();
  await page.goto(URL); await require('./unlock.cjs')(page); await page.waitForTimeout(2500);
  await page.reload(); await page.waitForTimeout(1500); // second load so the worker controls the page
  // 1. file served from IndexedDB by the service worker
  const r = await page.evaluate(async () => {
    const db = await new Promise(res => { const q = indexedDB.open('wxp'); q.onsuccess = () => res(q.result); });
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
    await new Promise(res => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put({ blob: new Blob([png], { type: 'image/png' }), name: 't.png', type: 'image/png', size: png.length }, 'abc123'); tx.oncomplete = res; });
    const resp = await fetch('wxp-files/abc123'); const missing = await fetch('wxp-files/nope');
    return { controlled: !!navigator.serviceWorker.controller, status: resp.status, type: resp.headers.get('content-type'), bytes: (await resp.arrayBuffer()).byteLength, missing: missing.status };
  });
  console.log('FILE VIA SW:', JSON.stringify(r));
  // 2. offline: app shell still loads
  const ctx = page.context(); await ctx.setOffline(true); await page.reload(); await page.waitForTimeout(2000);
  console.log('OFFLINE reload ok, header present:', await page.getByText('Estimate').first().isVisible().catch(() => false)); await ctx.setOffline(false);
  // 3. update banner: ship a new build while the page is open
  console.log('banner before:', await page.getByText('A new version of wXp is ready.').count());
  execSync("cp src/main.tsx /tmp/main.bak && echo 'console.info(\"wxp-update-test\");' >> src/main.tsx && npx vite build >/dev/null 2>&1", { cwd: '/home/claude/wxp' });
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await page.waitForTimeout(2500);
  console.log('banner after new build:', await page.getByText('A new version of wXp is ready.').count());
  await page.screenshot({ path: out + '/s1-05-update-banner.png', clip: { x: 0, y: 0, width: 1400, height: 120 } });
  try { await page.getByRole('button', { name: 'Update now' }).click({ timeout: 5000 }); await page.waitForTimeout(3000); } catch (e) { console.log('no Update now button:', e.message.split('\n')[0]); }
  console.log('banner after Update now:', await page.getByText('A new version of wXp is ready.').count());
  execSync("cp /tmp/main.bak src/main.tsx && npx vite build >/dev/null 2>&1", { cwd: '/home/claude/wxp' });
  await b.close();
})();
