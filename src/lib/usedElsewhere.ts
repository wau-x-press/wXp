import type { Category, PriceEntry } from '../types';
import { getConfirmedLinks } from '../myLinks';
import { getDescriptionLibrary } from '../descriptionLibrary';

/** v3.63 Latest BOQ categories, kept in sync by App so any size dropdown can see every row */
let boqCategories: Category[] = [];
export function setBoqCategories(c: Category[]) { boqCategories = c || []; }

/** Section size of a timber size, ignoring prefixes (HWD/DAR), "mm", spacing and length: "HWD 150×38mm X 3M" → "150x38" */
export function sectionKey(s: string): string {
  const m = (s || '').match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  return m ? `${Number(m[1])}x${Number(m[2])}` : '';
}

const loose = (s: string) => (s || '').toLowerCase().replace(/[x×]/g, 'x').replace(/mm/g, '').replace(/\s+/g, '');

export interface ElsewhereMatch {
  description: string;
  size: string;
  entry: PriceEntry;
  supplier: string;
  from: string;
}

/** Rated uses of the same timber anywhere: BOQ rows, My Links and saved descriptions */
export function findUsedElsewhere(query: string, priceDatabase: PriceEntry[], excludeEntryIds: Set<string> = new Set()): ElsewhereMatch[] {
  const q = query.trim();
  if (!q || q === '-') return [];
  const key = sectionKey(q);
  const lq = loose(q);
  const byId = new Map(priceDatabase.map(p => [p.id, p]));
  const out: ElsewhereMatch[] = [];
  const seen = new Set<string>();
  const add = (description: string, size: string, entryId: string | undefined, from: string) => {
    const entry = entryId ? byId.get(entryId) : undefined;
    if (!entry || entry.rate <= 0 || seen.has(entry.id) || excludeEntryIds.has(entry.id)) return;
    const sz = size && size !== '-' ? size : entry.size;
    const hit = key
      ? sectionKey(sz) === key || sectionKey(entry.size) === key
      : loose(sz).includes(lq) || loose(description).includes(lq);
    if (!hit) return;
    seen.add(entry.id);
    out.push({ description: description || entry.description, size: sz, entry, supplier: entry.supplierName || '', from });
  };
  for (const cat of boqCategories) {
    for (const it of cat.items || []) add(it.description, it.size, it.rateSource?.priceEntryId, cat.label);
  }
  for (const l of getConfirmedLinks()) add(l.description, l.size, l.priceEntryId, 'My Links');
  for (const d of getDescriptionLibrary()) add((d as { description?: string }).description || '', '', d.linkedRate?.priceEntryId, 'Saved description');
  return out.slice(0, 8);
}
