/** Take-Off ⇄ BOQ: add summary rows to the BOQ as linked rows, and find which rows are linked. */
import { AppState, Category, EstimateItem, PriceEntry } from '../types';
import { priceTakeoffItems } from './match';
import { SumRow, TRADES, TradeId } from './model';
import { suKey, SuRow } from './sketchup';

export function linkedItems(state: AppState): Map<string, { item: EstimateItem; cat: Category }> {
  const m = new Map<string, { item: EstimateItem; cat: Category }>();
  for (const cat of state.categories) for (const item of cat.items) if (item.takeoffKey && !m.has(item.takeoffKey)) m.set(item.takeoffKey, { item, cat });
  return m;
}

/** Category a trade's rows go into: the template category when the project has it, else one named after the trade. */
/** Framing that belongs with another part of the BOQ: roof framing with Roofing, floors/stairs/decks with Foundation. */
export function boqTradeFor(key: string, trade: TradeId): { trade: TradeId; cat: string; label: string } {
  const t = TRADES.find(x => x.id === trade)!;
  if (trade === 'carpentry' && key.startsWith('roof.')) return { trade, cat: 'roofing', label: 'Roof framing' };
  if (trade === 'carpentry' && /^(frm\.bearer|frm\.joist|flr\.|stair\.|deck\.)/.test(key)) return { trade, cat: 'foundation', label: 'Floor framing & stairs' };
  return { trade, cat: t.cat, label: t.label };
}

function categoryFor(cats: Category[], where: { trade: TradeId; cat: string; label: string }): { cats: Category[]; id: string } {
  const byId = cats.find(c => c.id === where.cat);
  if (byId) return { cats, id: byId.id };
  const byLabel = cats.find(c => c.label.toLowerCase().includes(where.label.split(/[ ,&]/)[0].toLowerCase()));
  if (byLabel) return { cats, id: byLabel.id };
  const id = `to_${where.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  if (cats.some(c => c.id === id)) return { cats, id };
  return { cats: [...cats, { id, label: where.label, items: [] }], id };
}

/** Add summary rows to the BOQ (skips rows already linked). Rates link from the price database where the name matches. */
export function addRowsToBoq(state: AppState, rows: SumRow[]): { categories: Category[]; added: number } {
  const linked = linkedItems(state);
  let cats = state.categories.map(c => ({ ...c, items: [...c.items] }));
  let added = 0;
  const stamp = Date.now();
  for (const r of rows) {
    if (linked.has(r.key)) continue;
    const res = categoryFor(cats, boqTradeFor(r.key, r.trade));
    cats = res.cats;
    const ci = cats.findIndex(c => c.id === res.id);
    const cat = cats[ci];
    let maxSuffix = 0;
    for (const it of cat.items) { const s = parseInt(it.itemNo.split('.')[1]); if (!isNaN(s) && s > maxSuffix) maxSuffix = s; }
    const item: EstimateItem = {
      id: `to_${stamp}_${added}`, categoryId: cat.id, enabled: true, itemNo: `${ci + 1}.${maxSuffix + 1}`, displayNo: '',
      description: r.desc, size: r.size || '-', qty: r.order, unit: r.orderUnit, rate: 0, total: 0, overrides: {}, takeoffKey: r.key,
    };
    cats[ci] = { ...cat, items: [...cat.items, item] };
    added++;
  }
  if (added) {
    // Price only the new rows (never re-price rows that are already in the BOQ).
    const fresh = cats.flatMap(c => c.items.filter(it => it.id.startsWith(`to_${stamp}_`)));
    const priced = priceTakeoffItems([{ id: 'new', label: 'new', items: fresh }], state.materials || [], state.priceDatabase || [])[0].items;
    const byId = new Map(priced.map(it => [it.id, it]));
    cats = cats.map(c => ({ ...c, items: c.items.map(it => byId.get(it.id) ?? it) }));
  }
  return { categories: cats, added };
}

/** v6.4: a BOQ row that changed size in SketchUp, with the rate its old row had. */
export interface RateOffer { key: string; desc: string; oldSize: string; size: string; rate: number; unit: string }

/** Old rates worth offering: the new size has no BOQ row yet and the old one has a rate. Never applied by itself. */
export function rateOffers(state: AppState, moved: { from: SuRow; to: SuRow }[], summary: SumRow[]): RateOffer[] {
  const links = linkedItems(state);
  const now = new Map(summary.map(r => [r.key, r]));
  const out = new Map<string, RateOffer>();
  for (const { from, to } of moved) {
    const key = suKey(to), row = now.get(key), old = links.get(suKey(from))?.item;
    const rate = old ? (old.overrides?.rate ?? old.rate) : 0;
    if (!row || links.has(key) || out.has(key) || !(rate > 0)) continue;
    out.set(key, { key, desc: to.desc, oldSize: from.size, size: to.size, rate, unit: row.orderUnit });
  }
  return [...out.values()];
}

/** Put the accepted old rates on the new rows (as a typed rate, so the price database does not replace it). */
export function applyOldRates(categories: Category[], offers: RateOffer[]): Category[] {
  if (!offers.length) return categories;
  const by = new Map(offers.map(o => [o.key, o.rate]));
  return categories.map(c => ({
    ...c,
    items: c.items.map(it => {
      const rate = it.takeoffKey ? by.get(it.takeoffKey) : undefined;
      if (rate === undefined) return it;
      return { ...it, rate, rateSource: undefined, overrides: { ...it.overrides, rate, rateOverridden: true, rateSource: undefined } };
    }),
  }));
}

/** Link an existing BOQ row to a summary key (or unlink with key = undefined). */
export function setItemLink(state: AppState, itemId: string, key: string | undefined): Category[] {
  return state.categories.map(c => ({ ...c, items: c.items.map(it => it.id === itemId ? { ...it, takeoffKey: key } : it) }));
}

/** v6.2: a price entry added by the app for an item that has no price yet ("Price missing"). Cleared by typing a rate. */
export const isPriceMissing = (p: { unpriced?: boolean; rate: number }) => !!p.unpriced && !(p.rate > 0);
const priceKey = (d: string, s: string, u: string) => `${d}|${s}|${u}`.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * v6.2: every linked take-off row that still has no rate gets an unpriced entry in the price database (one per
 * description + size + unit, reused when it is already there) and follows it, so pricing it once in Prices
 * prices it everywhere. Rows you priced by hand and rows with a rate are left alone.
 */
export function flagMissingPrices(state: AppState, categories: Category[], onlyKeys?: Set<string>): { categories: Category[]; priceDatabase: PriceEntry[]; flagged: number } {
  const db = [...(state.priceDatabase || [])];
  const byKey = new Map(db.map(p => [priceKey(p.description, p.size || '', p.unit || ''), p]));
  let flagged = 0, seq = 0;
  const stamp = Date.now().toString(36);
  const today = new Date().toISOString().slice(0, 10);
  const cats = categories.map(c => ({
    ...c,
    items: c.items.map(it => {
      if (!it.takeoffKey || (onlyKeys && !onlyKeys.has(it.takeoffKey))) return it;
      if (it.rate > 0 || it.overrides?.rateOverridden || (it.overrides?.rate ?? 0) > 0) return it;
      const src = it.overrides?.rateSource ?? it.rateSource;
      if (src && db.some(p => p.id === src.priceEntryId)) return it;
      const k = priceKey(it.description, it.size || '', it.unit || '');
      let p = byKey.get(k);
      if (!p) {
        p = { id: `pm_${stamp}_${seq++}`, description: it.description, size: it.size && it.size !== '-' ? it.size : '', unit: it.unit || '', rate: 0, supplierName: '', quoteRef: '', quoteDate: today, keywords: [], aliases: [], unpriced: true };
        db.push(p); byKey.set(k, p);
      }
      const rateSource = { priceEntryId: p.id, supplierName: p.supplierName, quoteRef: p.quoteRef };
      if (p.rate > 0) return { ...it, rate: p.rate, rateSource, overrides: { ...it.overrides, rate: p.rate, rateSource } };
      flagged++;
      return { ...it, rateSource, overrides: { ...it.overrides, rateSource } };
    }),
  }));
  return { categories: cats, priceDatabase: db, flagged };
}
