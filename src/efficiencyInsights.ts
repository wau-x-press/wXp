import { getPackageSettings, applyEstimateSource, docStatus, DOC_LABELS } from './lib/finalPackage';
import type { AppState } from './types';
import { normalizeSize, resolveCoverSettings } from './types';
import { findLibraryEntry } from './descriptionLibrary';
import { getConfirmedLinks, linkKey } from './myLinks';
import { computeFinalList } from './lib/finalList';
import { estimateInfo } from './lib/estimateLabel';
import { sketchDrawingProblems } from './lib/sketchDrawings';

export type InsightKind = 'unlinked-row' | 'size-no-price' | 'duplicate-material' | 'stale-rate' | 'unsaved-description' | 'my-link-mismatch' | 'cover-incomplete' | 'qty-formula' | 'build-pricing' | 'estimated-rate' | 'size-rate-conflict' | 'final-list' | 'final-package' | 'sketch-drawing';

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  detail: string;
  suggestion: string;
  /** Present when a one-click fix is available */
  fix?: { label: string; description?: string; buildId?: string; entryId?: string };
}

const STALE_DAYS = 90;

export function computeInsights(state: AppState): Insight[] {
  const out: Insight[] = [];
  const items = state.categories.flatMap(c => c.items.map(i => ({ ...i, cat: c.label })));
  const priceById = new Map(state.priceDatabase.map(p => [p.id, p]));

  // 1. BOQ rows with no rate
  const noRate = items.filter(i => i.enabled && (i.qty || 0) > 0 && !(i.overrides?.rate ?? i.rate));
  if (noRate.length) out.push({
    id: 'unlinked-rows', kind: 'unlinked-row',
    title: `${noRate.length} BOQ row${noRate.length > 1 ? 's' : ''} without a rate`,
    detail: noRate.slice(0, 5).map(i => `${i.cat}: ${i.description || '(blank)'} ${i.size || ''}`).join(' · '),
    suggestion: 'Open the row and pick a size — the size links the rate. Use the link icon in the Rate column.',
  });

  // 2. Material sizes with no price entry
  const missing: string[] = [];
  for (const m of state.materials) {
    const sizes = new Set(m.priceEntryIds.map(id => priceById.get(id)).filter(Boolean).map(p => normalizeSize(p!.size || '')));
    for (const s of m.sizeAliases || []) {
      const label = s.label;
      if (label && !sizes.has(normalizeSize(label))) missing.push(`${m.name} ${label}`);
    }
  }
  if (missing.length) out.push({
    id: 'sizes-no-price', kind: 'size-no-price',
    title: `${missing.length} material size${missing.length > 1 ? 's' : ''} with no price`,
    detail: missing.slice(0, 6).join(' · '),
    suggestion: 'Pick these sizes in a BOQ row — the app will ask you to link or type a rate, saved for every project.',
  });

  // 2b. v3.49 Same size, different rates across materials
  const bySize = new Map<string, { label: string; rates: Map<string, string[]> }>();
  for (const m of state.materials) {
    for (const id of m.priceEntryIds) {
      const p = priceById.get(id);
      if (!p || !(p.rate > 0)) continue;
      const n = normalizeSize(p.size || '');
      if (!n) continue;
      const g = bySize.get(n) || { label: p.size, rates: new Map() };
      const r = p.rate.toFixed(2);
      g.rates.set(r, [...(g.rates.get(r) || []), m.name]);
      bySize.set(n, g);
    }
  }
  const conflicts = [...bySize.values()].filter(g => g.rates.size > 1);
  if (conflicts.length) out.push({
    id: 'size-rate-conflicts', kind: 'size-rate-conflict',
    title: `${conflicts.length} size${conflicts.length > 1 ? 's have' : ' has'} different rates across materials`,
    detail: conflicts.slice(0, 4).map(g => `${g.label}: ${[...g.rates.entries()].map(([r, ms]) => `K${r} (${[...new Set(ms)].join(', ')})`).join(' vs ')}`).join(' · '),
    suggestion: 'Sizes are shared between materials. When you pick one of these sizes the app asks which rate to use — consider updating the older rate so they agree.',
  });

  // 3. Likely duplicate materials
  const byName = new Map<string, string[]>();
  for (const m of state.materials) {
    if (m.parentMaterialId) continue;
    const key = m.name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
    byName.set(key, [...(byName.get(key) || []), m.name]);
  }
  const dups = [...byName.values()].filter(v => v.length > 1);
  if (dups.length) out.push({
    id: 'dup-materials', kind: 'duplicate-material',
    title: `${dups.length} likely duplicate material${dups.length > 1 ? 's' : ''}`,
    detail: dups.slice(0, 5).map(d => d.join(' / ')).join(' · '),
    suggestion: 'Merge them in the Price Database (Materials → Merge) so sizes and rates live in one place.',
  });

  // 4. Stale rates
  const cutoff = Date.now() - STALE_DAYS * 86400000;
  const usedIds = new Set(items.map(i => (i.overrides?.rateSource ?? i.rateSource)?.priceEntryId).filter(Boolean));
  const stale = state.priceDatabase.filter(p => {
    const t = Date.parse(p.quoteDate || '');
    return !isNaN(t) && t < cutoff && (usedIds.size === 0 || usedIds.has(p.id));
  });
  if (stale.length) out.push({
    id: 'stale-rates', kind: 'stale-rate',
    title: `${stale.length} rate${stale.length > 1 ? 's' : ''} older than ${STALE_DAYS} days`,
    detail: stale.slice(0, 5).map(p => `${p.description} ${p.size} K${p.rate} (${p.supplierName || 'no supplier'})`).join(' · '),
    suggestion: 'Request fresh supplier quotes and import them — price change alerts will show the difference.',
  });

  // 4b. v3.66 — estimates that can't be told apart (no timber section) or traced (no source)
  const broken = state.priceDatabase
    .filter(p => p.isEstimate || p.autoCalc)
    .map(p => ({ p, info: estimateInfo(p, state.priceDatabase, state.materials) }))
    .filter(x => x.info.sectionUnknown || x.info.sourceUnknown);
  broken.slice(0, 5).forEach(({ p, info }) => out.push({
    id: `estimate-incomplete-${p.id}`, kind: 'estimated-rate',
    title: `Estimate "${p.description} ${info.sizeLabel}" is missing its ${[info.sectionUnknown && 'section', info.sourceUnknown && 'source'].filter(Boolean).join(' and ')}`,
    detail: `${p.supplierName || 'No supplier'} · ${p.quoteRef || 'no ref'} · K${p.rate.toFixed(2)}${broken.length > 5 ? ` · ${broken.length - 5} more like this in Price Database → Estimated` : ''}`,
    suggestion: 'Without the section (e.g. 150×38) it looks like every other estimate in the rate search. Re-run the estimate from the right quote line, or delete it.',
    fix: { label: 'Repair estimate', entryId: p.id },
  }));

  // 4a. v3.48 — rows priced from an auto-estimate (traceable, replace with a real quote when possible)
  const estRows = items.filter(i => { const pe = priceById.get((i.overrides?.rateSource ?? i.rateSource)?.priceEntryId || ''); return i.enabled && !!pe && (pe.isEstimate || !!pe.autoCalc); });
  if (estRows.length) out.push({
    id: 'estimated-rates', kind: 'estimated-rate',
    title: `${estRows.length} row${estRows.length > 1 ? 's' : ''} use estimated rates`,
    detail: estRows.slice(0, 6).map(i => `${i.cat}: ${i.description} ${i.size || ''}`).join(' · '),
    suggestion: 'These rates are auto-calculated (dotted underline in the Rate column). Search "estimated" in Ctrl+K to find them, and import a real quote to replace them.',
  });

  // 4b. Rows whose rate differs from a confirmed My Link
  const myLinks = new Map(getConfirmedLinks().flatMap(l => [l.description, ...(l.aliases || [])].map(d => [linkKey(d, l.size), l] as const)));
  const mismatch = items.filter(i => {
    const l = myLinks.get(linkKey(i.overrides?.description ?? i.description ?? '', i.overrides?.size ?? i.size ?? ''));
    return l && Math.abs(l.rate - (i.overrides?.rate ?? i.rate ?? 0)) > 0.005;
  });
  if (mismatch.length) out.push({
    id: 'my-link-mismatch', kind: 'my-link-mismatch',
    title: `${mismatch.length} row${mismatch.length > 1 ? 's' : ''} differ from My Links`,
    detail: mismatch.slice(0, 5).map(i => {
      const l = myLinks.get(linkKey(i.overrides?.description ?? i.description ?? '', i.overrides?.size ?? i.size ?? ''));
      return `${i.cat}: ${i.description} ${i.size || ''} K${(i.overrides?.rate ?? i.rate) || 0} → K${l?.rate}`;
    }).join(' · '),
    suggestion: 'Click the ⭐ in the Rate column of each row to review and apply your confirmed rate.',
  });

  // 5. Descriptions typed often but not saved to the library
  const counts = new Map<string, number>();
  for (const i of items) {
    const d = (i.overrides?.description ?? i.description ?? '').trim();
    if (d.length > 3) counts.set(d, (counts.get(d) || 0) + 1);
  }
  for (const [d, n] of counts) {
    if (n >= 2 && !findLibraryEntry(d)) out.push({
      id: `unsaved:${d}`, kind: 'unsaved-description',
      title: `"${d}" used ${n}× but not saved`,
      detail: 'Saving it makes it an instant suggestion in every project.',
      suggestion: 'Save to the Description Library.',
      fix: { label: 'Save to library', description: d },
    });
  }
  // 6. Cover page gaps
  const cp = state.coverPage;
  const cs = resolveCoverSettings(cp);
  if (cs.show.description && !cp.projectDescription.trim()) out.push({
    id: 'cover-no-description', kind: 'cover-incomplete',
    title: 'Cover page has no project description',
    detail: 'The description area is turned on but empty.',
    suggestion: 'Add a short scope in Cover Page → Project Description, or switch the section off.',
  });
  if (cs.show.signature && cp.useDigitalSignature && !cp.signature) out.push({
    id: 'cover-no-signature', kind: 'cover-incomplete',
    title: 'Cover page is not signed',
    detail: 'Digital signature is on but nothing has been drawn.',
    suggestion: 'Draw your signature in Cover Page → Digital Signature.',
  });
  if (cs.show.render && !cp.renderImageUrl) out.push({
    id: 'cover-no-render', kind: 'cover-incomplete',
    title: 'Cover render is on but has no image',
    detail: 'The cover shows a plain gradient where the 3D render should be.',
    suggestion: 'Upload a render in Cover Page → 3D Render, or switch the render off.',
  });
  // 6b. 3D sketches inserted as drawing sheets need a unique drawing number (v3.76)
  const skBad = sketchDrawingProblems(state);
  if (skBad.length) out.push({
    id: 'sketch-drawing-numbers', kind: 'sketch-drawing',
    title: `${skBad.length} 3D sheet${skBad.length === 1 ? '' : 's'} in Drawings need a number`,
    detail: skBad.map(b => `${b.title || 'Untitled'}: ${b.problem}`).join(' · '),
    suggestion: 'Open 3D Draft, click "Drawing sheet" and give the 3D sheet a number no other drawing uses.',
  });
  // 7. Qty formulas that can't be read, or whose linked row was deleted (v3.26)
  const badF = items.filter(i => i.qtyFormulaError);
  if (badF.length) out.push({
    id: 'qty-formula-errors', kind: 'qty-formula',
    title: `${badF.length} qty formula${badF.length > 1 ? 's' : ''} with an error`,
    detail: badF.slice(0, 5).map(i => `${i.cat} ${i.displayNo || i.itemNo}: ${i.qtyFormulaError}`).join(' · '),
    suggestion: 'Open the Qty cell (red dot), fix the formula, or type a plain number. The qty was left unchanged.',
  });
  const brokenF = items.filter(i => i.qtyFormulaBroken);
  if (brokenF.length) out.push({
    id: 'qty-formula-broken', kind: 'qty-formula',
    title: `${brokenF.length} qty link${brokenF.length > 1 ? 's' : ''} to a deleted row`,
    detail: brokenF.slice(0, 5).map(i => `${i.cat} ${i.displayNo || i.itemNo}: was ${i.qtyFormulaBroken}`).join(' · '),
    suggestion: 'These kept their last value. Re-link them with @ in the Qty cell, or type the number to clear the warning.',
  });
  // v3.32 build pricing
  for (const v of state.buildVersions || []) {
    if (v.supplierQuoteId) {
      const removed = new Set(v.removedItemIds || []);
      const basePriced = items.filter(i => i.enabled && !removed.has(i.id) && v.itemRates?.[i.id] === undefined);
      if (basePriced.length) out.push({
        id: `build-base-priced:${v.id}`, kind: 'build-pricing',
        title: `${v.name}: ${basePriced.length} row${basePriced.length > 1 ? 's' : ''} still on the base price`,
        detail: `Not found in the ${v.supplierName || 'selected'} quote: ` + basePriced.slice(0, 5).map(i => `${i.description || '(blank)'} ${i.size || ''}`.trim()).join(' · '),
        suggestion: 'Open the build\'s pricing and type the hardware\'s rate for these rows, or untick them if this hardware doesn\'t supply them.',
        fix: { label: `Open ${v.name} pricing`, buildId: v.id },
      });
    }
    const badExtras = (v.extraItems || []).filter(x => !x.description.trim() || x.rate === 0);
    // v3.37 per-row build links pointing at a price entry that no longer exists
    const priceIds = new Set((state.priceDatabase || []).map(p => p.id));
    const staleLinks = items.filter(i => { const r = v.itemRateRefs?.[i.id]; return r?.priceEntryId && !priceIds.has(r.priceEntryId); });
    if (staleLinks.length) out.push({
      id: `build-stale-link:${v.id}`, kind: 'build-pricing',
      title: `${v.name}: ${staleLinks.length} row${staleLinks.length > 1 ? 's' : ''} linked to a deleted price`,
      detail: staleLinks.slice(0, 5).map(i => `${i.description || '(blank)'} ${i.size || ''}`.trim()).join(' · '),
      suggestion: 'Click the row\'s build Rate and link a current price, or choose "Use base rate".',
      fix: { label: `Open ${v.name} pricing`, buildId: v.id },
    });
    if (badExtras.length) out.push({
      id: `build-bad-extras:${v.id}`, kind: 'build-pricing',
      title: `${v.name}: ${badExtras.length} added item${badExtras.length > 1 ? 's' : ''} missing a description or rate`,
      detail: badExtras.slice(0, 5).map(x => `${x.description.trim() || '(no description)'} — K${x.rate}`).join(' · '),
      suggestion: 'Fill in the description and rate, or delete the added item.',
      fix: { label: `Open ${v.name} pricing`, buildId: v.id },
    });
  }
  // v3.61 Final List — locked rows some hardwares have no price for
  const fl = computeFinalList(state);
  if (fl.hardwares.length > 1) {
    const gaps = fl.rows.filter(r => r.missing.length > 0);
    if (gaps.length) out.push({
      id: 'final-list-missing', kind: 'final-list',
      title: `Final List: ${gaps.length} locked row${gaps.length > 1 ? 's' : ''} missing a price from some hardwares`,
      detail: gaps.slice(0, 5).map(r => `${r.item.description || '(blank)'} — no price from ${r.missing.map(id => fl.hardwares.find(h => h.id === id)?.name).join(', ')}`).join(' · '),
      suggestion: "Price these rows in each hardware's build so the cheapest pick is a fair comparison.",
    });
  }
  // v3.68 Final Package — included documents with missing info
  {
    const fp = getPackageSettings(state);
    const priced = applyEstimateSource(state, fp.source);
    const inc = fp.order.filter(k => fp.included[k] !== false);
    const missing = inc.filter(k => docStatus(priced, k).status === 'missing');
    if (missing.length) out.push({
      id: 'final-package-missing', kind: 'final-package',
      title: `Final Package: ${missing.length} document${missing.length > 1 ? 's' : ''} missing info`,
      detail: missing.map(k => `${DOC_LABELS[k]} — ${docStatus(priced, k).note}`).join(' · '),
      suggestion: 'Open Final Package (header button or Ctrl+K) to see the pre-flight check before delivering to the client.',
    });
  }
  return out;
}
