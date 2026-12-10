/**
 * Page Help tour check (v5.7). Opens every page on a desktop, a laptop and a phone screen, runs
 * every tour step (the page tour and the App basics tour) and FAILS if any step's part is missing,
 * hidden or off-screen, or if the step card covers the part it explains.
 *
 *   npm run build && node e2e/tours.cjs                 # empty app + made-up demo data
 *   WXP_DATA=<your backup.json> node e2e/tours.cjs      # also with your real data (stays on this computer)
 *
 * Passes:
 *   empty  — a fresh, empty app: every step without `needs` must be on screen.
 *   demo   — the check adds made-up data through the app itself (a BOQ row, a build, a take-off slab,
 *            a drawing and a sketch). Optional steps must now show too, except the few in ALLOW_SKIP.
 *   backup — only with WXP_DATA: your save file is imported and every tour runs again.
 *
 * The start-up password screen is skipped by setting its "unlocked" flag for this test browser only
 * (or typed from WXP_TEST_PASSWORD when that is set). Options: WXP_URL=<running app> to test a server
 * that is already running; TOUR_ONLY=boq,takeoff to run some pages; TOUR_LAYOUTS=phone; TOUR_PASSES=demo.
 */
const { spawn } = require('child_process');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }

const ROOT = path.resolve(__dirname, '..');
const PORT = 4181;
const LAYOUTS = [
  { name: 'desktop', width: 1600, height: 950 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'laptop-zoom85', width: 1366, height: 768, zoom: 0.85 }, // View ▸ zoom (CSS zoom on <html>)
  { name: 'phone', width: 360, height: 740 },
].filter(l => !process.env.TOUR_LAYOUTS || process.env.TOUR_LAYOUTS.split(',').includes(l.name));
const PAGES = ['boq', 'takeoff', 'timber', 'compare', 'dashboard', 'cover', 'drawings', '3dDraft', 'business', 'invoice', 'rentInvoice', 'poster', 'photoId']
  .filter(p => !process.env.TOUR_ONLY || process.env.TOUR_ONLY.split(',').includes(p));
// Optional steps that may stay hidden even with demo data, and why.
const ALLOW_SKIP = {
  demo: {
    'Missing build quantities': 'only when a build lacks quantities',
    'Cut list': 'needs timber rows with a size and length',
    'Apply the cheapest': 'needs two supplier quotes for the same items',
    'One row per item': 'the demo take-off is a slab, which has no table',
  },
  backup: {
    'Missing build quantities': 'only when a build lacks quantities',
    'Apply the cheapest': 'needs two supplier quotes for the same items',
    'Lock & sticky note': 'the first category may be empty', 'Row ON switch': 'the first category may be empty', 'Link to a rate': 'the first category may be empty',
    'Row menu (⋮)': 'all rows may be locked', 'Drag to reorder': 'the first category may be empty', 'Row card': 'the first category may be empty',
    'Build column': 'may have no build', 'Price this build': 'may have no build',
    'Adjust': 'may have no drawing files', 'Details': 'may have no drawings', 'Delete a sketch': 'may have no sketches', 'Print Preview': 'may have no sketches',
    'Element list': 'may have no take-off', 'Fold the list away': 'may have no take-off', 'Measurements': 'may have no take-off', 'Workings (dimension paper)': 'may have no take-off',
    'Add to BOQ': 'may have no take-off', 'Cut list': 'may have no timber rows',
    'Consumables': 'may have no take-off', 'One row per item': 'may have no take-off', 'Show or hide consumables': 'may have no take-off',
    'Client and stage': 'may have no business job', 'The money on this job': 'may have no business job', 'Rough estimate and quote': 'may have no business job',
    'Payment stages': 'may have no business job', 'Variations': 'may have no business job', 'Costs': 'may have no business job',
    'Invoice lines and GST': 'may have no business invoice', 'Payments received': 'may have no business invoice', 'Print the invoice': 'may have no business invoice', 'Next quote number': 'the quote may already have a number',
  },
};
// A 1×1 PNG for the demo drawing and sketch
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const failures = [];
let checked = 0, skippedTotal = 0;

async function startServer() {
  if (process.env.WXP_URL) return { url: process.env.WXP_URL, stop: () => {} };
  const p = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore', detached: true });
  const url = `http://127.0.0.1:${PORT}/`;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await sleep(250); }
  return { url, stop: () => { try { process.kill(-p.pid); } catch { p.kill(); } } };
}

async function openApp(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: LAYOUTS[0].width, height: LAYOUTS[0].height } });
  if (!process.env.WXP_TEST_PASSWORD) await ctx.addInitScript(() => { try { sessionStorage.setItem('wxp-unlocked', '1'); } catch { /* ignore */ } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(url);
  if (process.env.WXP_TEST_PASSWORD) await require('./unlock.cjs')(page);
  await page.waitForSelector('[data-tour="top-tabs"]', { timeout: 20000 });
  await sleep(800);
  return { ctx, page, errors };
}

const goPage = async (page, id) => {
  await page.evaluate(i => window.dispatchEvent(new CustomEvent('wxp:goto-page', { detail: i })), id);
  await sleep(id === 'takeoff' || id === 'dashboard' ? 900 : 600);
};

async function closeOverlays(page) {
  for (let i = 0; i < 3; i++) {
    if (!(await page.locator('[role=dialog], [role=menu]').count())) return;
    await page.keyboard.press('Escape'); await sleep(250);
  }
}

/** Run one tour from the Help Desk and check every step. */
async function runTour(page, label, which) {
  await closeOverlays(page);
  await page.keyboard.press('F1');
  const start = page.getByTestId(which === 'basics' ? 'tour-start-basics' : 'tour-start-page');
  await start.waitFor({ timeout: 8000 });
  await start.click();
  await page.getByTestId('tour').waitFor({ timeout: 8000 });
  const seen = [];
  for (let guard = 0; guard < 80; guard++) {
    await page.waitForFunction(() => { const t = document.querySelector('[data-testid=tour]'); return !t || t.getAttribute('data-state') !== 'pending'; }, null, { timeout: 12000 });
    const info = await page.evaluate(() => {
      const t = document.querySelector('[data-testid=tour]');
      if (!t) return null;
      const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      return {
        step: t.getAttribute('data-step'), title: t.getAttribute('data-step-title'), state: t.getAttribute('data-state'),
        required: t.getAttribute('data-required') === '1', targets: t.getAttribute('data-targets'),
        skipped: JSON.parse(t.getAttribute('data-skipped') || '[]'),
        spot: r(document.querySelector('[data-testid=tour-spot]')), card: r(document.querySelector('[data-testid=tour-card]')),
        arrow: !!document.querySelector('[data-testid=tour-arrow]'), vw: innerWidth, vh: innerHeight,
      };
    });
    if (!info) break;
    seen.push(info);
    checked++;
    const where = `${label} › "${info.title}" (${info.targets || 'no target'})`;
    const before = failures.length;
    if (info.state === 'missing' || info.state === 'hidden') failures.push(`${where}: part is ${info.state}`);
    else if (info.state === 'offscreen') failures.push(`${where}: part is off-screen`);
    else if (info.state === 'ok') {
      const s = info.spot, c = info.card;
      if (!s) failures.push(`${where}: no spotlight drawn`);
      else {
        const inView = s.x + s.w > 0 && s.y + s.h > 0 && s.x < info.vw && s.y < info.vh;
        if (!inView) failures.push(`${where}: spotlight outside the window`);
        // The card must not cover a small part (big parts like a whole table may sit under it)
        const small = s.w * s.h < info.vw * info.vh * 0.2;
        if (small && c) {
          const ix = Math.max(0, Math.min(s.x + s.w, c.x + c.w) - Math.max(s.x, c.x)), iy = Math.max(0, Math.min(s.y + s.h, c.y + c.h) - Math.max(s.y, c.y));
          if (ix * iy > s.w * s.h * 0.25) failures.push(`${where}: the step card covers the part (part ${JSON.stringify(s)} card ${JSON.stringify(c)})`);
          if (!info.arrow) failures.push(`${where}: no arrow pointing at the part`);
        }
      }
      if (c && (c.y < -1 || c.x < -1 || c.y + c.h > info.vh + 1 || c.x + c.w > info.vw + 1)) failures.push(`${where}: step card goes off the screen`);
    }
    if (process.env.TOUR_SHOTS && failures.length > before) await page.screenshot({ path: path.join(process.env.TOUR_SHOTS, `fail-${failures.length}.png`) });
    await page.getByTestId('tour-next').click();
    await page.waitForFunction(prev => { const t = document.querySelector('[data-testid=tour]'); return !t || t.getAttribute('data-step') !== prev; }, info.step, { timeout: 8000 }).catch(() => failures.push(`${where}: Next did not move on`));
  }
  if (await page.getByTestId('tour').count()) { failures.push(`${label}: tour did not finish`); await page.keyboard.press('Escape'); }
  const skipped = seen.length ? seen[seen.length - 1].skipped : [];
  skippedTotal += skipped.length;
  return { steps: seen.length, skipped };
}

async function checkAll(page, pass) {
  for (const L of LAYOUTS) {
    await page.setViewportSize({ width: L.width, height: L.height });
    await sleep(900);
    await page.evaluate(z => { document.documentElement.style.zoom = z ? String(z) : ''; }, L.zoom || 0);
    await closeOverlays(page);
    for (const id of PAGES) {
      await goPage(page, id);
      const label = `[${pass}/${L.name}] ${id}`;
      const r = await runTour(page, label, 'page');
      const bad = pass === 'empty' ? [] : r.skipped.filter(t => !(ALLOW_SKIP[pass] || {})[t]);
      bad.forEach(t => failures.push(`${label} › "${t}": skipped although there is data for it`));
      console.log(`${label}: ${r.steps} steps${r.skipped.length ? ` · skipped (optional): ${r.skipped.join(', ')}` : ''}`);
    }
    await goPage(page, 'boq');
    const r = await runTour(page, `[${pass}/${L.name}] basics`, 'basics');
    console.log(`[${pass}/${L.name}] App basics: ${r.steps} steps${r.skipped.length ? ` · skipped: ${r.skipped.join(', ')}` : ''}`);
  }
  await page.setViewportSize({ width: LAYOUTS[0].width, height: LAYOUTS[0].height });
  await sleep(600);
}

/** Made-up demo data, added through the app the way a person would. */
async function addDemoData(page) {
  await page.setViewportSize({ width: 1600, height: 950 }); await sleep(800);
  await goPage(page, 'boq');
  await page.locator('[data-tour="add-item"]').first().click(); await sleep(500);
  await page.keyboard.type('Demo plywood sheet'); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(200); await closeOverlays(page);
  await page.getByRole('button', { name: /Build version/ }).first().click(); await sleep(600); await closeOverlays(page);
  await goPage(page, 'takeoff');
  await page.locator('[data-tour="takeoff-step-takeoff"]').click(); await sleep(300);
  await page.locator('[data-tour="takeoff-add"]').first().click(); await sleep(300);
  await page.getByRole('menuitem', { name: /Concrete floor slab/ }).click(); await sleep(600);
  await goPage(page, 'drawings');
  await page.locator('input[type=file][accept="image/*,.pdf"]').first().setInputFiles({ name: 'demo-sheet.png', mimeType: 'image/png', buffer: PNG }); await sleep(1500);
  await closeOverlays(page);
  await goPage(page, '3dDraft');
  await page.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: 'demo-sketch.png', mimeType: 'image/png', buffer: PNG }); await sleep(1500);
  await closeOverlays(page);
  // Business: a job and an invoice
  await goPage(page, 'business');
  await page.locator('[data-tour="biz-tab-jobs"]').first().click(); await sleep(300);
  await page.locator('[data-tour="biz-new-job"]').first().click(); await sleep(500);
  await page.locator('[data-tour="biz-tab-invoices"]').first().click(); await sleep(300);
  await page.locator('[data-tour="biz-new-invoice"]').first().click(); await sleep(500);
  await page.locator('[data-tour="biz-tab-dash"]').first().click(); await sleep(300);
}

async function importBackup(page, file) {
  await page.setViewportSize({ width: 1600, height: 950 }); await sleep(600);
  await page.locator('input[type=file][accept=".json"]').first().setInputFiles(file); await sleep(1000);
  const ok = page.getByRole('button', { name: /restore|import|continue|yes/i });
  if (await ok.count()) await ok.last().click();
  await sleep(4000); await closeOverlays(page);
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch();
  const passes = ['empty', 'demo', ...(process.env.WXP_DATA ? ['backup'] : [])].filter(p => !process.env.TOUR_PASSES || process.env.TOUR_PASSES.split(',').includes(p));
  const allErrors = [];
  try {
    for (const pass of passes) {
      const { ctx, page, errors } = await openApp(browser, server.url);
      if (pass === 'demo') await addDemoData(page);
      if (pass === 'backup') await importBackup(page, process.env.WXP_DATA);
      await checkAll(page, pass);
      allErrors.push(...errors.map(e => `[${pass}] page error: ${e}`));
      await ctx.close();
    }
  } catch (e) {
    failures.push(`Tour check crashed: ${e.message}`);
  } finally {
    await browser.close();
    server.stop();
  }
  allErrors.forEach(e => failures.push(e));
  console.log(`\nChecked ${checked} tour steps (${skippedTotal} optional steps skipped).`);
  if (failures.length) {
    console.log(`\nTOUR CHECK FAILED — ${failures.length} problem(s):`);
    failures.forEach(f => console.log('  ✗ ' + f));
    process.exit(1);
  }
  console.log('TOUR CHECK PASSED ✓');
})();
