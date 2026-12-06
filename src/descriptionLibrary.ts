import { kv } from '@/platform/kv';
/**
 * Description Library — persists user-edited BOQ descriptions in localStorage
 * so they can be reused as autocomplete suggestions across all projects.
 */

const LIBRARY_KEY = 'wxp_description_library_v1';

export interface LibraryEntry {
  id: string;
  text: string;
  /** How many times this description has been used */
  useCount: number;
  /** ISO timestamp of when it was first added */
  addedAt: string;
  /** ISO timestamp of last use */
  lastUsedAt: string;
  /** Rate this description is linked to (snapshot kept in case the price entry is removed) */
  linkedRate?: LinkedRate;
}

export interface LinkedRate {
  priceEntryId: string;
  materialId?: string;
  materialName: string;
  size: string;
  unit: string;
  rate: number;
  supplierName?: string;
  quoteRef?: string;
  linkedAt: string;
}

/** Find a library entry by exact (case-insensitive) text */
export function findLibraryEntry(text: string): LibraryEntry | undefined {
  const t = text.trim().toLowerCase();
  return getDescriptionLibrary().find(e => e.text.toLowerCase() === t);
}

/** Save (or replace) the rate link for a description, creating the library entry if needed */
export function linkDescriptionRate(text: string, link: Omit<LinkedRate, 'linkedAt'>): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  saveDescription(trimmed);
  const entries = getDescriptionLibrary();
  const e = entries.find(x => x.text.toLowerCase() === trimmed.toLowerCase());
  if (!e) return;
  e.linkedRate = { ...link, linkedAt: new Date().toISOString() };
  persist(entries);
}

/** Merge an imported library (from backup/JSON) into the local one. Imported links fill gaps; newer links win. */
export function importDescriptionLibrary(list: unknown): void {
  if (!Array.isArray(list)) return;
  const entries = getDescriptionLibrary();
  for (const raw of list as LibraryEntry[]) {
    if (!raw || typeof raw.text !== 'string') continue;
    const existing = entries.find(e => e.text.toLowerCase() === raw.text.toLowerCase());
    if (!existing) { entries.push(raw); continue; }
    existing.useCount = Math.max(existing.useCount, raw.useCount || 0);
    if (raw.linkedRate && (!existing.linkedRate || raw.linkedRate.linkedAt > existing.linkedRate.linkedAt)) {
      existing.linkedRate = raw.linkedRate;
    }
  }
  persist(entries);
}

export function getDescriptionLibrary(): LibraryEntry[] {
  try {
    const raw = kv.getItem(LIBRARY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(entries: LibraryEntry[]) {
  kv.setItem(LIBRARY_KEY, JSON.stringify(entries));
}

/**
 * Save a description to the library. If it already exists (case-insensitive),
 * bump its useCount and lastUsedAt. Otherwise create a new entry.
 */
export function saveDescription(text: string): void {
  const trimmed = text.trim();
  if (!trimmed || trimmed === 'Custom Item' || trimmed === '-') return;

  const entries = getDescriptionLibrary();
  const existing = entries.find(e => e.text.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    existing.useCount++;
    existing.lastUsedAt = new Date().toISOString();
    // Update text to latest casing
    existing.text = trimmed;
  } else {
    entries.push({
      id: `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      useCount: 1,
      addedAt: new Date().toISOString(),
      lastUsedAt: new Date().toISOString(),
    });
  }
  persist(entries);
}

/**
 * Search the library for descriptions matching a query string.
 * Returns results sorted by useCount (most used first).
 */
export function searchDescriptions(query: string, limit = 10): LibraryEntry[] {
  if (!query.trim()) return [];
  const q = query.toLowerCase().trim();
  const entries = getDescriptionLibrary();
  return entries
    .filter(e => e.text.toLowerCase().includes(q))
    .sort((a, b) => b.useCount - a.useCount)
    .slice(0, limit);
}

/** Update a library entry's text */
export function updateDescription(id: string, newText: string): void {
  const entries = getDescriptionLibrary();
  const entry = entries.find(e => e.id === id);
  if (entry) {
    entry.text = newText.trim();
    persist(entries);
  }
}

/** Delete a library entry */
export function deleteDescription(id: string): void {
  persist(getDescriptionLibrary().filter(e => e.id !== id));
}

/** Get all entries sorted by most recently used */
export function getAllDescriptionsSorted(): LibraryEntry[] {
  return getDescriptionLibrary().sort((a, b) => b.useCount - a.useCount);
}
