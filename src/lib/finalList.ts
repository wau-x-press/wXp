import type { AppState, BuildVersion, Category, EstimateItem } from '../types';
import {
  getCategorySubtotal, getVersionCategorySubtotal, getVersionItemQty, isRemovedInVersion, withLabourFreight,
} from '../engine';
import { rowStatus } from './boqGrouping';

/** v3.61 Final List / Best Price — cheapest hardware per locked row, with per-row overrides. */
export interface FinalListSettings {
  /** 'base' or a BuildVersion id whose quantities are used */
  qtySource: string;
  /** itemId → hardware (build version id) or 'base' chosen by hand */
  overrides: Record<string, string>;
}

export const OPEN_FINAL_LIST_EVENT = 'wxp:open-final-list';
export const openFinalList = () => window.dispatchEvent(new Event(OPEN_FINAL_LIST_EVENT));

export interface Hardware { id: string; name: string; buildName: string }

export interface FinalRow {
  item: EstimateItem;
  categoryId: string;
  qty: number;
  prices: Record<string, number | undefined>;
  cheapestId: string | null;
  chosenId: string; // hardware id or 'base'
  rate: number;
  total: number;
  overridden: boolean;
  missing: string[]; // hardware ids with no price
}

export interface FinalListResult {
  hardwares: Hardware[];
  rows: FinalRow[];
  qtySource: string;
  /** Total per hardware over rows it has prices for, plus how many rows it is missing */
  hardwareTotals: Record<string, { total: number; missing: number; fullTotal: number }>;
  finalTotal: number;
  finalGrand: number;
}

export function getFinalSettings(state: AppState): FinalListSettings {
  const s = state.finalList;
  const validSource = s && (s.qtySource === 'base' || state.buildVersions.some(v => v.id === s.qtySource));
  return { qtySource: validSource ? s!.qtySource : 'base', overrides: s?.overrides || {} };
}

/** Hardwares = the Base estimate plus every build that has its own prices
 *  (from a supplier quote, per-row links or typed rates). */
export function getHardwares(state: AppState): Hardware[] {
  const builds = state.buildVersions
    .filter(v => v.supplierQuoteId || v.supplierName || Object.values(v.itemRates || {}).some(r => typeof r === 'number' && r > 0))
    .map(v => ({ id: v.id, name: v.supplierName || v.name, buildName: v.name }));
  return [{ id: 'base', name: 'Base estimate', buildName: 'Base' }, ...builds];
}

/** A hardware's own price for a row — undefined when that hardware has none. */
export function hardwarePrice(v: BuildVersion, itemId: string): number | undefined {
  if (isRemovedInVersion(v, itemId)) return undefined;
  const r = v.itemRates?.[itemId];
  return typeof r === 'number' && r > 0 ? r : undefined;
}

export function computeFinalList(state: AppState): FinalListResult {
  const settings = getFinalSettings(state);
  const hardwares = getHardwares(state);
  const versions = new Map(state.buildVersions.map(v => [v.id, v]));
  const qtyVer = settings.qtySource === 'base' ? null : versions.get(settings.qtySource) || null;
  const rows: FinalRow[] = [];
  const hardwareTotals: FinalListResult['hardwareTotals'] = {};
  hardwares.forEach(h => { hardwareTotals[h.id] = { total: 0, missing: 0, fullTotal: 0 }; });

  for (const cat of state.categories) {
    for (const item of cat.items) {
      if (rowStatus(item) !== 'complete') continue;
      if (qtyVer && isRemovedInVersion(qtyVer, item.id)) continue;
      const qty = qtyVer ? getVersionItemQty(qtyVer, item) : item.qty;
      const prices: Record<string, number | undefined> = {};
      const missing: string[] = [];
      let cheapestId: string | null = null;
      for (const h of hardwares) {
        const p = h.id === 'base'
          ? (item.rate > 0 ? item.rate : undefined)
          : hardwarePrice(versions.get(h.id)!, item.id);
        prices[h.id] = p;
        if (p === undefined) missing.push(h.id);
        else if (cheapestId === null || p < prices[cheapestId]!) cheapestId = h.id;
      }
      const ov = settings.overrides[item.id];
      const ovValid = ov !== undefined && prices[ov] !== undefined;
      const chosenId = ovValid ? ov! : cheapestId ?? 'base';
      const rate = prices[chosenId] ?? item.rate;
      const total = qty * rate;
      rows.push({ item, categoryId: cat.id, qty, prices, cheapestId, chosenId, rate, total, overridden: ovValid && ov !== cheapestId, missing });
      for (const h of hardwares) {
        const p = prices[h.id];
        const t = hardwareTotals[h.id];
        if (p === undefined) { t.missing++; t.fullTotal += qty * item.rate; }
        else { t.total += qty * p; t.fullTotal += qty * p; }
      }
    }
  }
  const finalTotal = rows.reduce((s, r) => s + r.total, 0);
  return { hardwares, rows, qtySource: settings.qtySource, hardwareTotals, finalTotal, finalGrand: withLabourFreight(state, finalTotal) };
}

/* ---- Overview source: which estimate the Overview shows ---- */

export function getOverviewSource(state: AppState): string {
  const s = state.overviewSource;
  if (s === 'base') return 'base';
  if (s === 'final') return 'final';
  if (s && state.buildVersions.some(v => v.id === s)) return s;
  return computeFinalList(state).rows.length > 0 ? 'final' : 'base';
}

export function overviewSourceLabel(state: AppState, source: string): string {
  if (source === 'base') return 'Base estimate';
  if (source === 'final') return 'Final List (best price)';
  return state.buildVersions.find(v => v.id === source)?.name || 'Build';
}

/** Category subtotal for the chosen Overview source. */
export function categorySubtotalFor(state: AppState, cat: Category, source: string, final?: FinalListResult): number {
  if (source === 'base') return getCategorySubtotal(cat);
  if (source === 'final') {
    const f = final || computeFinalList(state);
    return f.rows.filter(r => r.categoryId === cat.id).reduce((s, r) => s + r.total, 0);
  }
  const v = state.buildVersions.find(b => b.id === source);
  return v ? getVersionCategorySubtotal(cat, v) : getCategorySubtotal(cat);
}
