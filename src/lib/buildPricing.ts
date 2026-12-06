import { AppState, BuildVersion, EstimateItem, PriceEntry, SupplierQuote, normalizeSize } from '../types';

/** All price entries a supplier quote covers (items + matched raw lines). */
export function quoteEntries(quote: SupplierQuote, priceDatabase: PriceEntry[]): PriceEntry[] {
  const byId = new Map(priceDatabase.map(p => [p.id, p]));
  const out = new Map<string, PriceEntry>();
  for (const e of quote.items) out.set(e.id, e);
  for (const r of quote.rawLines || []) {
    const e = byId.get(r.priceEntryId);
    if (e && !out.has(e.id)) out.set(e.id, { ...e, rate: r.rate });
  }
  return [...out.values()];
}

const norm = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Find this quote's price for a BOQ row: material link first, then description + size. */
export function matchQuoteEntry(item: EstimateItem, entries: PriceEntry[], state: AppState): PriceEntry | null {
  const size = normalizeSize(item.size || '');
  const sizeOk = (e: PriceEntry) => !size || size === '-' || normalizeSize(e.size || '') === size;
  if (item.materialId) {
    const mat = state.materials.find(m => m.id === item.materialId);
    if (mat) {
      const ids = new Set(mat.priceEntryIds);
      const hit = entries.find(e => ids.has(e.id) && sizeOk(e));
      if (hit) return hit;
    }
  }
  const d = norm(item.description);
  if (!d) return null;
  return entries.find(e => sizeOk(e) && (norm(e.description) === d || (e.aliases || []).some(a => norm(a) === d))) || null;
}

/** Price every base row of a build from a quote. Unmatched rows fall back to the base rate. */
export function applyQuoteToBuild(version: BuildVersion, quote: SupplierQuote, state: AppState): { patch: Partial<BuildVersion>; matched: number; unmatched: number } {
  const entries = quoteEntries(quote, state.priceDatabase);
  const itemRates: Record<string, number> = {};
  const itemRateSources: Record<string, 'quote' | 'manual'> = {};
  // Keep hand-typed rates
  for (const [id, src] of Object.entries(version.itemRateSources || {})) {
    if (src === 'manual' && version.itemRates?.[id] !== undefined) { itemRates[id] = version.itemRates[id]; itemRateSources[id] = 'manual'; }
  }
  let matched = 0, unmatched = 0;
  for (const cat of state.categories) for (const item of cat.items) {
    if (itemRateSources[item.id] === 'manual') continue;
    const hit = matchQuoteEntry(item, entries, state);
    if (hit) { itemRates[item.id] = hit.rate; itemRateSources[item.id] = 'quote'; matched++; }
    else unmatched++;
  }
  return { patch: { itemRates, itemRateSources, itemRateRefs: {}, supplierQuoteId: quote.id, supplierName: quote.supplierName }, matched, unmatched };
}
