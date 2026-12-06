import type { AppState, EstimateItem, SupplierQuote } from '../types';
import { computeFinalList } from './finalList';
import { isRemovedInVersion } from '../engine';

/** One supplier quotation that priced rows in the BOQ. */
export interface QuoteRef {
  key: string;
  supplier: string;
  ref: string;
  date: string;
  items: number;
}

/** Every quote used by the BOQ for the chosen estimate source ('final' | 'base' | build id). */
export function usedQuoteRefs(state: AppState, source: string): QuoteRef[] {
  const byEntry = new Map<string, SupplierQuote>();
  state.supplierQuotes.forEach(q => q.items.forEach(e => byEntry.set(e.id, q)));
  const byId = new Map(state.supplierQuotes.map(q => [q.id, q]));
  const refs = new Map<string, QuoteRef>();
  const addQuote = (q: SupplierQuote) => {
    const r = refs.get(q.id) || { key: q.id, supplier: q.supplierName.trim().toUpperCase(), ref: q.quotationNumber || q.quoteRef, date: q.date, items: 0 };
    r.items++; refs.set(q.id, r);
  };
  const entries = new Map((state.priceDatabase || []).map(e => [e.id, e]));
  const norm = (x?: string) => (x || '').trim().toLowerCase();
  const addItem = (it: EstimateItem) => {
    const rs = it.rateSource;
    if (!rs) return;
    const q = rs.priceEntryId ? byEntry.get(rs.priceEntryId) : undefined;
    if (q) return addQuote(q);
    const pe = rs.priceEntryId ? entries.get(rs.priceEntryId) : undefined;
    const supplier = (rs.supplierName || pe?.supplierName || '').trim();
    const ref = (rs.quoteRef || pe?.quoteRef || '').trim();
    // Manual rates aren't supplier quotes — never list them as references.
    if (!supplier || /^manual( entry)?$/i.test(supplier)) return;
    // Same quote under another spelling (e.g. "XQT000000 (R1)") → merge into the real quote.
    const base = norm(ref).replace(/\s*\(r\d+\)$/, '');
    const match = ref && state.supplierQuotes.find(x => norm(x.supplierName) === norm(supplier) && [norm(x.quoteRef), norm(x.quotationNumber)].includes(base));
    if (match) return addQuote(match);
    const key = `${norm(supplier)}|${norm(ref)}`;
    const r = refs.get(key) || { key, supplier: supplier.toUpperCase(), ref, date: pe?.quoteDate || '', items: 0 };
    r.items++; refs.set(key, r);
  };
  const live = (it: EstimateItem) => it.enabled && it.qty > 0;
  const build = (id: string) => state.buildVersions.find(v => v.id === id);

  if (source === 'final') {
    computeFinalList(state).rows.forEach(r => {
      const v = r.chosenId !== 'base' ? build(r.chosenId) : undefined;
      const q = v?.supplierQuoteId ? byId.get(v.supplierQuoteId) : undefined;
      if (q) addQuote(q); else addItem(r.item);
    });
  } else if (source !== 'base' && build(source)) {
    const v = build(source)!;
    const q = v.supplierQuoteId ? byId.get(v.supplierQuoteId) : undefined;
    state.categories.forEach(c => c.items.filter(live).forEach(it => {
      if (isRemovedInVersion(v, it.id)) return;
      if (q && v.itemRates?.[it.id] !== undefined) addQuote(q); else addItem(it);
    }));
  } else {
    state.categories.forEach(c => c.items.filter(live).forEach(addItem));
  }
  const edits = state.finalPackage?.quoteRefEdits || {};
  return [...refs.values()]
    .map(r => ({ ...r, ...edits[r.key] }))
    .sort((a, b) => a.supplier.localeCompare(b.supplier) || (a.date || '').localeCompare(b.date || ''));
}

/** The refs that will print — used ones minus any the user switched off. */
export function printedQuoteRefs(state: AppState, source: string): QuoteRef[] {
  const off = new Set(state.finalPackage?.excludedQuoteRefs || []);
  return usedQuoteRefs(state, source).filter(r => !off.has(r.key));
}
