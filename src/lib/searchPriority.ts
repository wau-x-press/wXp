import { kv } from '@/platform/kv';
/** Ctrl+K search priority (mode + section order) — saved locally and carried in exports/backups. */
export type SearchMode = 'general' | 'priority';
export interface SearchPriority { mode: SearchMode; order: string[] }

const LS_MODE = 'wxp_search_mode';
const LS_ORDER = 'wxp_search_priority';
export const SEARCH_PRIORITY_EVENT = 'wxp:search-priority-changed';

export function getSearchPriority(): SearchPriority {
  let order: string[] = [];
  try { const v = JSON.parse(kv.getItem(LS_ORDER) || '[]'); if (Array.isArray(v)) order = v.filter(x => typeof x === 'string'); } catch { /* ignore */ }
  return { mode: kv.getItem(LS_MODE) === 'priority' ? 'priority' : 'general', order };
}

export function saveSearchPriority(p: SearchPriority) {
  kv.setItem(LS_MODE, p.mode);
  kv.setItem(LS_ORDER, JSON.stringify(p.order));
}

/** Restore from a backup file. Older backups without it leave the current setting alone. */
export function importSearchPriority(p: unknown) {
  if (!p || typeof p !== 'object') return;
  const v = p as Partial<SearchPriority>;
  saveSearchPriority({
    mode: v.mode === 'priority' ? 'priority' : 'general',
    order: Array.isArray(v.order) ? v.order.filter(x => typeof x === 'string') : [],
  });
  window.dispatchEvent(new Event(SEARCH_PRIORITY_EVENT));
}
