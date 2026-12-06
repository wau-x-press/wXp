// Windows app: a brand-new (empty) app + your backup JSON  ->  everything comes back, survives a restart.
//   WXP_TEST_PASSWORD=... xvfb-run -a node e2e/electron-import.cjs <backup.json> <outdir>
const { _electron: electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const [,, backup, out = os.tmpdir()] = process.argv;
const B = JSON.parse(fs.readFileSync(backup, 'utf8'));
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-ud-'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const launch = () => electron.launch({ executablePath: process.env.WXP_EXE || require(path.join(__dirname, '..', 'node_modules', 'electron')), args: process.env.WXP_EXE ? ['--no-sandbox'] : ['.', '--no-sandbox'], cwd: path.join(__dirname, '..'), env: { ...process.env, WXP_USER_DATA: userData } });
const read = (page) => page.evaluate(async () => {
  const db = await new Promise(res => { const r = indexedDB.open('wxp'); r.onsuccess = () => res(r.result); });
  const get = k => new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); });
  const j = async k => { try { return JSON.parse(await get(k) || 'null'); } catch { return null; } };
  const s = await j('wxp_session_v3a');
  return { s, projects: await j('wxp_projects_v3a'), notes: await j('wxp_notes_v1'), lib: await j('wxp_description_library_v1'), links: await j('wxp_confirmed_links_v1') };
});
const ids = a => [...new Set((a || []).map(x => x.id))].sort().join('|');
const uniq = a => new Set((a || []).map(x => x.id)).size;
const fileVh = (B.session?.versionHistory || []).map(v => v.id);
(async () => {
  let app = await launch(); let page = await app.firstWindow(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  await page.waitForLoadState('domcontentloaded'); await require('./unlock.cjs')(page); await page.waitForTimeout(3000);
  const fresh = await read(page);
  const items = (fresh.s?.categories || []).reduce((n, c) => n + c.items.length, 0);
  ok(items === 0 && (fresh.s?.materials || []).length === 0 && (fresh.s?.priceDatabase || []).length === 0 && (fresh.s?.supplierQuotes || []).length === 0, 'fresh app is empty (0 items, 0 materials, 0 prices, 0 quotes)');
  ok((fresh.s?.project?.name || '') === '' && !(fresh.s?.rentInvoice?.payeeName) && !(fresh.s?.rentInvoice?.accountNumber), 'fresh app has no project name / invoice details');
  await page.screenshot({ path: out + '/imp-0-fresh.png' });
  await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(backup); await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /^Restore$/ }).last().click(); await page.waitForTimeout(5000);
  await page.screenshot({ path: out + '/imp-1-imported.png' });
  const check = async (label) => {
    const r = await read(page);
    ok((r.s?.materials || []).length === uniq(B.materials) && ids(r.s.materials) === ids(B.materials), `${label}: materials ${uniq(B.materials)} (duplicates folded)`);
    ok(ids(r.s?.priceDatabase) === ids(B.priceDatabase), `${label}: price database ${B.priceDatabase.length}`);
    ok(ids(r.s?.supplierQuotes) === ids(B.supplierQuotes), `${label}: quotes ${B.supplierQuotes.length}`);
    ok((r.projects || []).length === B.projects.length, `${label}: projects ${B.projects.length}`);
    ok((r.notes || []).length === B.notes.length, `${label}: notes ${B.notes.length}`);
    ok((r.lib || []).length === B.descriptionLibrary.length, `${label}: description library ${B.descriptionLibrary.length}`);
    ok((r.links || []).length === B.confirmedLinks.length, `${label}: confirmed links ${B.confirmedLinks.length}`);
    const bi = B.session.categories.reduce((n, c) => n + c.items.length, 0), ri = r.s.categories.reduce((n, c) => n + c.items.length, 0);
    ok(bi === ri, `${label}: BOQ items ${bi}`);
    ok(!(r.s.versionHistory || []).some(v => fileVh.includes(v.id) && !/^vh_\d/.test(v.id)), `${label}: old history in the file was NOT copied into the app (${(r.s.versionHistory || []).length} entries, all the app's own)`);
    ok(r.s.versionHistory.some(v => v.version === require('../package.json').version), `${label}: this app's own newest history entry is there`);
  };
  await check('after import');
  if (process.env.WXP_SECOND) { // load an OLDER file on top: nothing may shrink or be replaced by older prices
    const before = await read(page);
    await (await page.$$('input[type=file][accept=".json"]'))[0].setInputFiles(process.env.WXP_SECOND); await page.waitForTimeout(1000);
    await page.getByRole('button', { name: /^Restore$/ }).last().click(); await page.waitForTimeout(5000);
    const after = await read(page);
    ok(ids(after.s.priceDatabase) === ids(before.s.priceDatabase) && JSON.stringify(after.s.priceDatabase.map(p => p.rate)) === JSON.stringify(before.s.priceDatabase.map(p => p.rate)), 'loading the old file again: prices unchanged');
    ok(ids(after.s.materials) === ids(before.s.materials) && ids(after.s.supplierQuotes) === ids(before.s.supplierQuotes), 'loading the old file again: materials + quotes unchanged');
    ok((after.notes || []).length === (before.notes || []).length, 'loading the old file again: notes not doubled');
  }
  await app.close(); app = await launch(); page = await app.firstWindow(); await page.waitForLoadState('domcontentloaded'); await require('./unlock.cjs')(page); await page.waitForTimeout(3500);
  await check('after restart');
  const body = await page.locator('body').innerText(); ok(/Estimate/.test(body) && body.length > 200, 'app shows the imported estimate');
  await page.screenshot({ path: out + '/imp-2-restarted.png' });
  ok(!errs.filter(e => !/favicon|Failed to load resource/.test(e)).length, 'no errors ' + JSON.stringify(errs.slice(0, 3)));
  await app.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
