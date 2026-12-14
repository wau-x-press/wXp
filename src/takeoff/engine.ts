/** Runs every element through its kind, then adds the lines into the summary (waste + stock rounding). */
import { kindById, Ctx, Geo, r3 } from './kinds';
import { SumRow, TakeoffState, TOElement, TOLine, normalizeTakeoff, tradeIndex, tradeLabel } from './model';
import { consumableLines } from './consumables';
import { elementForKind } from './elements';

/**
 * v6.1: bring one element's inputs up to date. Older saves keep opening: the kind's own upgrade runs
 * first (e.g. one stump grid → a list of stump groups), then any input added since gets its default.
 */
export function upgradeElement(el: TOElement, all: TOElement[]): TOElement {
  const k = kindById(el.kind);
  if (!k) return el;
  let p: Record<string, any> = { ...(el.params || {}) };
  if (k.upgrade) p = k.upgrade(p, all);
  for (const f of k.fields) if (!(f.k in p)) p[f.k] = JSON.parse(JSON.stringify(f.def));
  return { ...el, params: p };
}
/** v6.1: normalise settings and upgrade every element (used by the page and the engine). */
export function upgradeTakeoff(input: TakeoffState | undefined): TakeoffState {
  const t = normalizeTakeoff(input);
  return { ...t, elements: t.elements.map(e => upgradeElement(e, t.elements)) };
}

export interface TakeoffResult {
  lines: TOLine[];
  byElement: Record<string, TOLine[]>;
  summary: SumRow[];
  errors: { elementId: string; message: string }[];
}

const COUNT_UNITS = new Set(['no', 'pairs', 'item', 'sheets', 'week', 'trip', 'load', 'blocks', 'set', 'sets']);

export function computeTakeoff(input: TakeoffState | undefined): TakeoffResult {
  const t = upgradeTakeoff(input);
  const on = t.elements.filter(e => e.on !== false);
  const geo: Geo = { intWallArea: 0, extWallArea: 0, ceilingArea: 0, trimLm: 0, doorArea: 0, openingAreaInt: 0 };
  const ctx: Ctx = { s: t.settings, c: t.settings.c, elements: on, geo };
  const byElement: Record<string, TOLine[]> = {};
  const errors: TakeoffResult['errors'] = [];
  const run = (late: boolean) => {
    for (const el of on) {
      const k = kindById(el.kind);
      if (!k || !!k.late !== late) continue;
      try {
        const own = k.compute(el.params || {}, ctx, el);
        byElement[el.id] = [...own, ...consumableLines(el, own, t.settings)].map(l => ({ ...l, elementId: el.id, elementName: el.name, element: l.element || elementForKind(el.kind) || tradeLabel(l.trade) }));
      } catch (e) {
        byElement[el.id] = [];
        errors.push({ elementId: el.id, message: e instanceof Error ? e.message : String(e) });
      }
    }
  };
  run(false);
  run(true);
  const lines = on.flatMap(el => byElement[el.id] || []);
  return { lines, byElement, summary: summarize(lines, t), errors };
}

export function summarize(lines: TOLine[], t: TakeoffState): SumRow[] {
  const map = new Map<string, SumRow>();
  for (const l of lines) {
    let r = map.get(l.key);
    if (!r) {
      r = {
        key: l.key, trade: l.trade, desc: l.desc, size: l.size || '', unit: l.unit, net: 0, wastePct: 0, gross: 0,
        orderUnit: l.orderUnit || l.unit, per: l.per || 0, bulk: !!l.bulk, order: 0, info: !!l.info, cons: l.cons || undefined, sources: [],
      };
      r.wastePct = l.noWaste ? 0 : (t.settings.waste[l.trade] ?? 0);
      map.set(l.key, r);
    }
    r.net = r3(r.net + l.net);
    // Pieces that are never joined: lengths needed = pieces ÷ pieces per stock length
    if (l.whole && l.per && l.per > 0) {
      for (const d of l.dims) {
        if (d.ddt || d.d.length !== 1 || !(d.d[0] > 0)) continue;
        const L = d.d[0];
        const lengths = L <= l.per + 1e-9 ? d.t / Math.max(1, Math.floor(l.per / L + 1e-9)) : d.t * Math.ceil(L / l.per - 1e-9);
        r.pieceLengths = r3((r.pieceLengths || 0) + lengths);
      }
    }
    const group = l.element || tradeLabel(l.trade);
    const g = (r.groups ||= []).find(x => x.name === group);
    if (g) g.net = r3(g.net + l.net); else r.groups.push({ name: group, net: l.net });
    if (l.detail) {
      const d = (r.detail ||= { thickness: [], sheets: 0, grid: [], missing: false });
      if (l.detail.thickness && !d.thickness.includes(l.detail.thickness)) d.thickness.push(l.detail.thickness);
      if (l.detail.grid && !d.grid.includes(l.detail.grid)) d.grid.push(l.detail.grid);
      d.sheets += l.detail.sheets || 0;
      if (l.detail.missing) d.missing = true;
    }
    const s = r.sources.find(x => x.elementId === l.elementId);
    if (s) s.net = r3(s.net + l.net); else r.sources.push({ elementId: l.elementId || '', name: l.elementName || '', net: l.net });
  }
  const rows = Array.from(map.values());
  for (const r of rows) {
    r.gross = r3(r.net * (1 + r.wastePct / 100));
    r.order = orderQty(r);
    if (r.pieceLengths) r.order = Math.max(r.order, Math.ceil(r.pieceLengths * (1 + r.wastePct / 100) - 1e-9));
  }
  return rows.sort((a, b) => tradeIndex(a.trade) - tradeIndex(b.trade));
}

/** Round up to stock units (lengths, sheets, bags, rolls) or to the bulk step (0.5 m³). */
export function orderQty(r: Pick<SumRow, 'gross' | 'per' | 'bulk' | 'unit' | 'orderUnit'>): number {
  if (r.gross <= 0) return 0;
  if (r.per > 0) return r.bulk ? r3(Math.ceil(r.gross / r.per - 1e-9) * r.per) : Math.ceil(r.gross / r.per - 1e-9);
  if (COUNT_UNITS.has(r.orderUnit) || COUNT_UNITS.has(r.unit)) return Math.ceil(r.gross - 1e-9);
  return Math.round(r.gross * 100) / 100;
}

/** Quantity a linked BOQ row should take: the order quantity (stock units). */
export function takeoffQtyMap(t: TakeoffState | undefined): Map<string, SumRow> {
  const m = new Map<string, SumRow>();
  if (!t || !t.elements?.length) return m;
  for (const r of computeTakeoff(t).summary) m.set(r.key, r);
  return m;
}
