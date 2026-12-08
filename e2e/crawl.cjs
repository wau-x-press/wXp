const { chromium } = require('playwright');
const [,, backup, out] = process.argv;
const SKIP = /delete|remove|clear|reset|new project|discard|wipe|erase|lock all|unlock all|replace all|close|^x$|import json|import projects|upload|choose|link from|restore|undo|redo|dismiss/i;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1700, height: 1000 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write', 'microphone'] });
  const page = await ctx.newPage(); page.setDefaultTimeout(2500);
  let cur = 'init'; const findings = [];
  page.on('crash', () => console.log('PAGE CRASH in', cur)); page.on('close', () => console.log('PAGE closed in', cur)); page.on('pageerror', e => findings.push(`[${cur}] PAGEERROR ${e.message.slice(0, 200)}`));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|zite|Failed to load resource/.test(m.text())) findings.push(`[${cur}] console.error ${m.text().slice(0, 200)}`); });
  page.on('dialog', d => d.dismiss().catch(() => {}));
  page.on('popup', p => p.close().catch(() => {}));
  await page.goto('http://127.0.0.1:4174/'); await require('./unlock.cjs')(page); await page.waitForTimeout(2000);
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /restore|import|continue|yes/i }).last().click(); await page.waitForTimeout(3000);
  // v6.0.2: pages are opened from the dock (stable data-tour marks), not by the pre-6.0 menu names
  const views = [['dock-boq'], ['dock-takeoff'], ['dock-drawings'], ['dock-3dDraft'], ['dock-prices'], ['dock-overview']];
  const tried = new Set();
  const closeOverlays = async () => { for (let i = 0; i < 3; i++) { const c = page.getByRole('button', { name: /^(Close|Cancel)$/ }).first(); if (await c.isVisible().catch(() => false)) { await c.click({ timeout: 1200 }).catch(() => {}); await page.waitForTimeout(250); } } };
  const toastsNow = async () => (await page.locator('[data-sonner-toast]').allInnerTexts()).map(s => s.replace(/\n/g, ' '));
  for (const v of views) {
    await closeOverlays();
    for (const t of v) { await page.locator(`[data-tour="${t}"]`).first().click({ timeout: 3000 }).catch(() => findings.push(`nav fail ${t}`)); await page.waitForTimeout(700); }
    cur = v.join('>');
    const names = await page.evaluate(() => [...document.querySelectorAll('button,[role=tab],[role=menuitem]')].filter(e => e.offsetParent !== null).map(e => (e.getAttribute('aria-label') || e.innerText || e.title || '').trim().replace(/\s+/g, ' ')).filter(Boolean));
    console.log('view', cur, names.length, 'controls', 'findings so far', findings.length);
    for (const n of [...new Set(names)].slice(0, 90)) {
      if (SKIP.test(n) || tried.has(n)) continue; tried.add(n);
      const loc = page.locator('button,[role=tab]').filter({ hasText: n }).first();
      try {
        process.stdout.write('[' + n.slice(0,25) + '] '); await loc.click({ timeout: 1500 }); await page.waitForTimeout(450);
        const ts = await toastsNow();
        const bad = ts.filter(x => /fail|error|not available|NOT_YET|drive|zite|unavailable|couldn't|could not/i.test(x));
        if (bad.length) findings.push(`[${cur}] "${n}" -> toast: ${bad.join(' / ').slice(0, 200)}`);
        const blank = await page.evaluate(() => document.body.innerText.trim().length < 50);
        if (blank) { findings.push(`[${cur}] "${n}" -> BLANK PAGE`); await page.reload(); await page.waitForTimeout(2500); }
      } catch { /* not clickable now */ }
      if (page.isClosed()) { console.log('PAGE CLOSED after', n); process.exit(1); }
      for (let i = 0; i < 3; i++) await page.keyboard.press('Escape').catch(() => {});
      await closeOverlays();
      await page.waitForTimeout(150);
    }
  }
  console.log('clicked', tried.size, 'controls');
  console.log(findings.length ? [...new Set(findings)].join('\n') : 'NO FINDINGS');
  await b.close();
})();
