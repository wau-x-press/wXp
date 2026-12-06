import { kv } from '@/platform/kv';
import { useSyncExternalStore } from 'react';

export interface ConfirmedLink {
  id: string;
  description: string; // BOQ row description
  size: string;
  unit: string;
  rate: number;
  priceEntryId?: string;
  source: string; // full quote text as stored
  aliases?: string[]; // other descriptions that use this link
  supplier?: string;
  confirmedAt: string;
  updatedAt: string;
}

const KEY = 'wxp_confirmed_links_v1';
const SETTINGS_KEY = 'wxp_my_links_settings_v1';
const listeners = new Set<() => void>();
let cache: ConfirmedLink[] | null = null;

const norm = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const linkKey = (description: string, size: string) => `${norm(description)}|${norm(size)}`;

/** True when the link matches this description (main name or any alias) + size */
export function linkMatches(l: ConfirmedLink, description: string, size: string) {
  if (norm(l.size) !== norm(size)) return false;
  const d = norm(description);
  return norm(l.description) === d || (l.aliases || []).some(a => norm(a) === d);
}

export function getConfirmedLinks(): ConfirmedLink[] {
  if (cache) return cache;
  try { cache = JSON.parse(kv.getItem(KEY) || '[]'); } catch { cache = []; }
  if (!Array.isArray(cache)) cache = [];
  return cache;
}

function save(list: ConfirmedLink[]) {
  cache = list;
  try { kv.setItem(KEY, JSON.stringify(list)); } catch { /* quota */ }
  listeners.forEach(l => l());
}

/** Create or update the link for this description+size */
export function upsertConfirmedLink(l: Omit<ConfirmedLink, 'id' | 'confirmedAt' | 'updatedAt'>) {
  const now = new Date().toISOString();
  const list = getConfirmedLinks();
  const existing = list.find(x => linkMatches(x, l.description, l.size));
  if (existing) save(list.map(x => x.id === existing.id ? { ...x, ...l, description: x.description, aliases: x.aliases, updatedAt: now } : x));
  else save([{ ...l, id: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, confirmedAt: now, updatedAt: now }, ...list]);
}

export function updateConfirmedLink(id: string, u: Partial<ConfirmedLink>) {
  save(getConfirmedLinks().map(x => x.id === id ? { ...x, ...u, updatedAt: new Date().toISOString() } : x));
}

export function deleteConfirmedLink(id: string) {
  save(getConfirmedLinks().filter(x => x.id !== id));
}

export function findConfirmedLink(description: string, size: string) {
  return getConfirmedLinks().find(x => linkMatches(x, description, size));
}

/** Union-by-id merge — never shrinks; newer updatedAt wins */
export function importConfirmedLinks(data: unknown) {
  if (!Array.isArray(data)) return;
  const map = new Map(getConfirmedLinks().map(x => [x.id, x]));
  for (const raw of data as ConfirmedLink[]) {
    if (!raw?.id || !raw.description) continue;
    const cur = map.get(raw.id);
    if (!cur || (raw.updatedAt || '') > (cur.updatedAt || '')) map.set(raw.id, raw);
  }
  save([...map.values()]);
}

export function useConfirmedLinks() {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    getConfirmedLinks,
  );
}

export interface MyLinksSettings { sourceOfTruth: boolean; autoConfirm: boolean }
export function getMyLinksSettings(): MyLinksSettings {
  try { return { sourceOfTruth: false, autoConfirm: false, ...JSON.parse(kv.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { sourceOfTruth: false, autoConfirm: false }; }
}
export function setMyLinksSettings(s: MyLinksSettings) {
  kv.setItem(SETTINGS_KEY, JSON.stringify(s));
  listeners.forEach(l => l());
}
