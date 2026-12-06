// node scripts/make-icons.mjs — renders public/icons/*.png from favicon.svg (uses the preinstalled Playwright)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const svg = fs.readFileSync('public/icons/favicon.svg', 'utf8');
const maskable = svg.replace('rx="96"', 'rx="0"').replace(/<rect x="20"[^>]*\/>/, '').replace('font-size="196"', 'font-size="150"').replace('y="322"', 'y="300"');
const b = await chromium.launch(); const p = await b.newPage();
for (const [name, s, size] of [['icon-192', svg, 192], ['icon-512', svg, 512], ['icon-maskable-512', maskable, 512]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0">${s.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await b.close();
