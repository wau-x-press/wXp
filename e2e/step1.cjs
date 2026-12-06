// Headless check for build step 1. Usage: node e2e/step1.cjs <backup.json> [outdir]
const { chromium } = require('playwright');
const fs = require('fs');
const [,, backup, outdir = '/tmp'] = process.argv;
const URL = process.env.WXP_URL || 'http://127.0.0.1:4173/';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(URL); await require('./unlock.cjs')(page); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${outdir}/s1-01-fresh.png` });
  console.log('title:', await page.title());
  console.log('fresh materials in kv:', await page.evaluate(async () => { const r = indexedDB.open('wxp'); return await new Promise(res => { r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => res(q.result); }; }); }));
  // find the header import input
  const inputs = await page.$$('input[type=file][accept=".json"]'); console.log('json inputs:', inputs.length);
  await inputs[0].setInputFiles(backup);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${outdir}/s1-02-confirm.png` });
  // confirm dialog
  const btn = page.getByRole('button', { name: /restore|import|continue|yes/i }).last();
  console.log('confirm button text:', await btn.innerText().catch(() => 'none'));
  await btn.click().catch(e => console.log('click failed', e.message));
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${outdir}/s1-03-imported.png` });
  // read what is stored
  const summary = async () => page.evaluate(async () => {
    const db = await new Promise(res => { const r = indexedDB.open('wxp'); r.onsuccess = () => res(r.result); });
    const get = k => new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); });
    const s = JSON.parse(await get('wxp_session_v3a') || 'null'); const p = JSON.parse(await get('wxp_projects_v3a') || '[]');
    return s ? { materials: s.materials.length, prices: s.priceDatabase.length, quotes: s.supplierQuotes.length, projects: p.length, changeLog: (s.changeLog || []).length, name: s.project.name, versionHistory: (s.versionHistory || []).length, keys: await new Promise(res => { const q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => res(q.result); }) } : null;
  });
  console.log('AFTER IMPORT:', JSON.stringify(await summary()));
  await page.reload(); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${outdir}/s1-04-reloaded.png` });
  console.log('AFTER RELOAD :', JSON.stringify((await summary())));
  console.log('sw controller:', await page.evaluate(() => !!navigator.serviceWorker.controller));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await b.close();
})();
