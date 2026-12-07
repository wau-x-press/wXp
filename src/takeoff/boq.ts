/** Take-Off ⇄ BOQ: add summary rows to the BOQ as linked rows, and find which rows are linked. */
import { AppState, Category, EstimateItem } from '../types';
import { priceTakeoffItems } from './match';
import { SumRow, TRADES, TradeId } from './model';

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

/** Link an existing BOQ row to a summary key (or unlink with key = undefined). */
export function setItemLink(state: AppState, itemId: string, key: string | undefined): Category[] {
  return state.categories.map(c => ({ ...c, items: c.items.map(it => it.id === itemId ? { ...it, takeoffKey: key } : it) }));
}
