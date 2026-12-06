import { kv } from '@/platform/kv';
import { useSyncExternalStore } from 'react';
import type { EstimateItem } from '../types';

/** v3.56 — BOQ row status + optional grouped display (display order only, never saved) */
export type RowStatus = 'complete' | 'progress' | 'attention' | 'off';

export const GROUP_ORDER: { key: RowStatus; label: string }[] = [
  { key: 'complete', label: 'Locked & complete' },
  { key: 'progress', label: 'In progress' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'off', label: 'Off' },
];

export function rowHasWarning(it: EstimateItem): boolean {
  return it.unlinked === true || !(it.qty > 0) || !(it.rate > 0) || !!it.qtyFormulaError || !!it.qtyFormulaBroken;
}

export function rowStatus(it: EstimateItem): RowStatus {
  if (!it.enabled) return 'off';
  if (it.locked) return 'complete';
  return rowHasWarning(it) ? 'attention' : 'progress';
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const byItemNo = (a: EstimateItem, b: EstimateItem) =>
  collator.compare(String(a.displayNo || a.itemNo || ''), String(b.displayNo || b.itemNo || ''));

export function groupItems(items: EstimateItem[]) {
  return GROUP_ORDER.map(g => ({ ...g, items: items.filter(it => rowStatus(it) === g.key).sort(byItemNo) }))
    .filter(g => g.items.length > 0);
}

// ---- persisted UI state (per device, localStorage) ----
const KEY = 'wxp_boq_grouped';
const CKEY = 'wxp_boq_group_collapsed';
type S = { grouped: boolean; collapsed: RowStatus[] };
let state: S = (() => {
  try { return { grouped: kv.getItem(KEY) === '1', collapsed: JSON.parse(kv.getItem(CKEY) || '[]') }; }
  catch { return { grouped: false, collapsed: [] }; }
})();
const subs = new Set<() => void>();
const set = (next: S) => {
  state = next;
  try { kv.setItem(KEY, next.grouped ? '1' : '0'); kv.setItem(CKEY, JSON.stringify(next.collapsed)); } catch { /* ignore */ }
  subs.forEach(f => f());
};

/** Expand the status group a row sits in, so a "go to" can reach it. */
export function revealBoqRow(it: EstimateItem) {
  const k = rowStatus(it);
  if (state.grouped && state.collapsed.includes(k)) set({ ...state, collapsed: state.collapsed.filter(x => x !== k) });
}

export function useBoqGrouping() {
  const s = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
  return {
    grouped: s.grouped,
    collapsed: s.collapsed,
    setGrouped: (g: boolean) => set({ ...state, grouped: g }),
    toggleCollapsed: (k: RowStatus) => set({ ...state, collapsed: state.collapsed.includes(k) ? state.collapsed.filter(x => x !== k) : [...state.collapsed, k] }),
  };
}
