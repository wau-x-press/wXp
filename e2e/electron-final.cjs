// Windows app: Final Package -> PDF -> saved into <wXp folder>/Projects/<name>/Final, using the real screens.
const { _electron: electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-e2e-')); fs.mkdirSync(out, { recursive: true });
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-ud-')), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-folder-'));
const tree = (d, p = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? [p + e.name + '/', ...tree(path.join(d, e.name), p + e.name + '/')] : [p + e.name]);
(async () => {
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: ['.', '--no-sandbox'], cwd: path.join(__dirname, '..'), env: { ...process.env, WXP_USER_DATA: userData, WXP_TEST_FOLDER: folder } });
  const page = await app.firstWindow(); const logs = [];
  page.on('console', m => /\[pdf\]/.test(m.text()) && logs.push(m.text().slice(0, 200))); page.on('pageerror', e => logs.push('pageerror ' + e.message));
  await page.waitForLoadState('domcontentloaded'); await require('./unlock.cjs')(page); await page.waitForTimeout(4000);
  await page.evaluate(() => window.wxpDesktop.workspace.choose());
  await page.getByRole('button', { name: /Final Package/ }).first().click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: out + '/ef-1.png' });
  // 'Proof' builds every document of the package into one PDF without needing the red items fixed
  const dl = page.waitForEvent('download', { timeout: 90000 }).catch(() => null);
  const popup = app.waitForEvent('window', { timeout: 90000 }).catch(() => null);
  await page.getByRole('button', { name: /^Proof$/ }).click();
  const [d, w] = await Promise.race([Promise.all([dl, Promise.resolve(null)]), Promise.all([Promise.resolve(null), popup])]);
  await page.waitForTimeout(25000);
  for (const [i, win] of app.windows().entries()) { const u = win.url(); if (u.startsWith('blob:')) { const bytes = await win.evaluate(async () => [...new Uint8Array(await (await fetch(location.href)).arrayBuffer())]).catch(() => null); if (bytes) { fs.writeFileSync(out + `/proof-${i}.pdf`, Buffer.from(bytes)); console.log('proof pdf', i, bytes.length, 'bytes'); } } }
  console.log('download:', d ? d.suggestedFilename() : 'none', ' popup:', w ? w.url().slice(0, 60) : 'none');
  if (d) await d.saveAs(out + '/final.pdf');
  await page.waitForTimeout(3000);
  console.log('toasts:', (await page.locator('[data-sonner-toast]').allInnerTexts()).join(' / '));
  console.log('folder:', tree(folder)); console.log('logs:', logs);
  await page.screenshot({ path: out + '/ef-2.png' });
  const pdfs = tree(folder).filter(f => f.endsWith('.pdf') && f.includes('/Final/'));
  if (pdfs[0]) { fs.copyFileSync(path.join(folder, pdfs[0]), out + '/final.pdf'); console.log('saved', pdfs[0], fs.statSync(out + '/final.pdf').size, 'bytes'); }
  await app.close();
})().catch(e => { console.error(e); process.exit(2); });
