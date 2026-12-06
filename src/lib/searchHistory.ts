import { kv } from '@/platform/kv';
/** Global Search recent terms — saved locally and carried in exports/backups. */
const LS_KEY = 'wxp_search_history';
const MAX = 20;
export const SEARCH_HISTORY_EVENT = 'wxp:search-history-changed';

const clean = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string' || !x.trim()) continue;
    const t = x.trim();
    if (!out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= MAX) break;
  }
  return out;
};

export function getSearchHistory(): string[] {
  try { return clean(JSON.parse(kv.getItem(LS_KEY) || '[]')); } catch { return []; }
}

function save(list: string[]) {
  kv.setItem(LS_KEY, JSON.stringify(clean(list)));
  window.dispatchEvent(new Event(SEARCH_HISTORY_EVENT));
}

export function addSearchHistory(term: string) {
  const t = term.trim();
  if (!t) return;
  save([t, ...getSearchHistory().filter(x => x.toLowerCase() !== t.toLowerCase())]);
}

export function removeSearchHistory(term: string) {
  save(getSearchHistory().filter(x => x.toLowerCase() !== term.trim().toLowerCase()));
}

export function clearSearchHistory() { save([]); }

/** Restore from a backup file — merged with the searches already here, so the history carries on. Older backups without it leave it alone. */
export function importSearchHistory(data: unknown) {
  if (!Array.isArray(data)) return;
  save([...data, ...getSearchHistory()]);
}
