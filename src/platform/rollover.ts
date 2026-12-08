/**
 * The rollover database.
 *
 * Quotes, the price database, materials and notes are the long-term memory of wXp. They only ever GROW:
 *   - loading ANY file (old or new) adds what is missing; it never removes and never overwrites newer work;
 *   - the same record found in both places keeps the NEWER one, and every old price stays in its price history;
 *   - the only way something leaves is when you delete it yourself. A deletion is remembered (a "tombstone")
 *     so an older file cannot bring it back by accident. Tombstones travel inside save files too.
 *
 * Pure functions (no screens, no storage) except the small tombstone store at the bottom.
 */
import { kv } from './kv';

type Rec = { id: string; [k: string]: any };
export type Kind = 'price' | 'quote' | 'material' | 'note';
export type Tombstones = Record<Kind, Record<string, string>>;

export const emptyTombstones = (): Tombstones => ({ price: {}, quote: {}, material: {}, note: {} });
const ms = (s?: string) => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : 0; };
const uniq = <T,>(a: T[]) => [...new Set(a)];
export const noteKey = (text: string) => (text || '').trim().toLowerCase().replace(/\s+/g, ' ');

/* ── how new is a price entry / quote ── */
export function priceStamp(p: any): number {
  return Math.max(ms(p?.quoteDate), ms(p?.autoCalc?.createdAt), ...((p?.priceHistory || []).map((h: any) => ms(h?.date))), 0);
}
const histKey = (h: any) => `${h?.date}|${h?.rate}|${(h?.supplierName || '').toLowerCase()}`;

/** Same price entry in two places: keep the newer; nothing is lost - the other rate is pushed into price history. */
export function mergePrice(local: Rec, incoming: Rec): Rec {
  const newer = priceStamp(incoming) > priceStamp(local) ? incoming : local;
  const older = newer === local ? incoming : local;
  const hist = new Map<string, any>();
  for (const h of [...(local.priceHistory || []), ...(incoming.priceHistory || [])]) hist.set(histKey(h), h);
  if (older.rate !== newer.rate && older.rate != null) {
    const h = { rate: older.rate, date: older.quoteDate || '', supplierName: older.supplierName || '' };
    hist.set(histKey(h), h);
  }
  const priceHistory = [...hist.values()].sort((a, b) => ms(a.date) - ms(b.date));
  return { ...newer, ...(priceHistory.length ? { priceHistory } : {}) };
}

/** Same quote in two places: this device's copy wins, but lines it has not got are added. */
export function mergeQuote(local: Rec, incoming: Rec, tomb: Tombstones = emptyTombstones()): Rec {
  const have = new Set((local.items || []).map((i: Rec) => i.id));
  const extra = (incoming.items || []).filter((i: Rec) => i?.id && !have.has(i.id) && !tomb.price[i.id]);
  return extra.length ? { ...local, items: [...(local.items || []), ...extra] } : local;
}

const aliasKey = (a: any) => (a?.label || '').trim().toLowerCase();
const unionAliases = (a: any[] = [], b: any[] = []) => {
  const seen = new Set(a.map(aliasKey)); const out = [...a];
  for (const x of b) { const k = aliasKey(x); if (k && !seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
};
/** Same material in two places: this device's copy wins; aliases, sizes and price links are all added up. */
export function mergeMaterial(local: Rec, incoming: Rec): Rec {
  return {
    ...local,
    descriptionAliases: unionAliases(local.descriptionAliases, incoming.descriptionAliases),
    sizeAliases: unionAliases(local.sizeAliases, incoming.sizeAliases),
    priceEntryIds: uniq([...(local.priceEntryIds || []), ...(incoming.priceEntryIds || [])]),
    ...((local.childMaterialIds || incoming.childMaterialIds) ? { childMaterialIds: uniq([...(local.childMaterialIds || []), ...(incoming.childMaterialIds || [])]) } : {}),
  };
}

/** Union by id. Duplicate ids inside one list are folded together too. Never shrinks. */
export function mergeList<T extends Rec>(local: T[], incoming: T[], tomb: Record<string, string>, merge: (a: T, b: T) => T, honourTombstones = true): { list: T[]; added: number; updated: number } {
  const map = new Map<string, T>(); const order: string[] = [];
  let added = 0, updated = 0;
  for (const r of local || []) {
    if (!r || r.id == null) continue;
    if (map.has(r.id)) map.set(r.id, merge(map.get(r.id)!, r)); else { map.set(r.id, r); order.push(r.id); }
  }
  for (const r of incoming || []) {
    if (!r || r.id == null) continue;
    const cur = map.get(r.id);
    if (!cur) {
      if (honourTombstones && tomb[r.id]) continue; // you deleted this yourself
      map.set(r.id, r); order.push(r.id); added++;
    } else {
      const m = merge(cur, r);
      if (JSON.stringify(m) !== JSON.stringify(cur)) updated++;
      map.set(r.id, m);
    }
  }
  return { list: order.map(id => map.get(id)!), added, updated };
}

export interface MergeReport { added: number; updated: number; skippedDeleted: number }
export function mergeDatabase(
  local: { priceDatabase?: Rec[]; supplierQuotes?: Rec[]; materials?: Rec[] },
  incoming: { priceDatabase?: Rec[]; supplierQuotes?: Rec[]; materials?: Rec[] },
  tomb: Tombstones,
  honourTombstones = true,
) {
  const p = mergeList(local.priceDatabase || [], incoming.priceDatabase || [], tomb.price, mergePrice, honourTombstones);
  const q = mergeList(local.supplierQuotes || [], incoming.supplierQuotes || [], tomb.quote, (a, b) => mergeQuote(a, b, honourTombstones ? tomb : emptyTombstones()), honourTombstones);
  const m = mergeList(local.materials || [], incoming.materials || [], tomb.material, mergeMaterial, honourTombstones);
  const skipped = honourTombstones
    ? (incoming.priceDatabase || []).filter(r => tomb.price[r.id] && !(local.priceDatabase || []).some(x => x.id === r.id)).length
      + (incoming.supplierQuotes || []).filter(r => tomb.quote[r.id] && !(local.supplierQuotes || []).some(x => x.id === r.id)).length
      + (incoming.materials || []).filter(r => tomb.material[r.id] && !(local.materials || []).some(x => x.id === r.id)).length
    : 0;
  return {
    priceDatabase: p.list, supplierQuotes: q.list, materials: m.list,
    report: { added: p.added + q.added + m.added, updated: p.updated + q.updated + m.updated, skippedDeleted: skipped } as MergeReport,
  };
}

/** Notes: matched by their text; deleted ones stay deleted. Returns only the notes that are new. */
export function newNotes(existing: { id?: string; text?: string; createdAt?: string }[], incoming: any[], tomb: Record<string, string>, honourTombstones = true) {
  // A note is "already here" when its id is here, or when the same text with the same creation time is here
  // (older versions re-numbered notes on every import, so the id alone is not enough).
  // Two notes may say the same thing on purpose, so text alone never hides a note that has its own id.
  const ids = new Set(existing.map(n => n?.id).filter(Boolean));
  const have = new Set(existing.map(n => noteKey(n?.text || '')));
  const stamped = new Set(existing.map(n => noteKey(n?.text || '') + '|' + (n?.createdAt || '')));
  const out: any[] = [];
  for (const n of incoming || []) {
    const k = noteKey(n?.text || '');
    if (!k || (honourTombstones && tomb[k])) continue;
    const sk = k + '|' + (n?.createdAt || '');
    if (n?.id ? (ids.has(n.id) || (n.createdAt && stamped.has(sk))) : have.has(k)) continue;
    if (n?.id) ids.add(n.id);
    have.add(k); stamped.add(sk); out.push(n);
  }
  return out;
}

/** Notes that repeat an earlier note exactly (same text, same done-state). Keeps the oldest of each group. Returns the ids to drop. */
export function duplicateNoteIds(notes: { id: string; text?: string; completed?: boolean; createdAt?: string }[]): string[] {
  const sorted = [...notes].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const seen = new Set<string>(); const drop: string[] = [];
  for (const n of sorted) {
    const k = noteKey(n.text || '') + '|' + (n.completed ? 1 : 0);
    if (!noteKey(n.text || '')) continue;
    if (seen.has(k)) drop.push(n.id); else seen.add(k);
  }
  return drop;
}

/**
 * Two copies of the "database file" (what is in the app now + what the wXp folder already holds) -> one that has both.
 * Used when the folder file is saved (it must never shrink) and when the app starts (the folder rolls into the app).
 */
export function mergeDatabaseFiles(current: any, existing: any, honourTombstones = true) {
  const present = { price: new Set<string>((current.priceDatabase || []).map((r: Rec) => r.id)), quote: new Set<string>((current.supplierQuotes || []).map((r: Rec) => r.id)), material: new Set<string>((current.materials || []).map((r: Rec) => r.id)) };
  const tomb = mergeTombstones(current.tombstones ? { ...emptyTombstones(), ...current.tombstones } : emptyTombstones(), existing?.tombstones, present);
  const db = mergeDatabase(current, existing || {}, tomb, honourTombstones);
  const notes = [...(current.notes || []), ...newNotes(current.notes || [], existing?.notes || [], tomb.note, honourTombstones)];
  const lib = new Map<string, any>((current.descriptionLibrary || []).map((e: any) => [(e.text || '').toLowerCase(), e]));
  for (const e of existing?.descriptionLibrary || []) { const k = (e?.text || '').toLowerCase(); if (k && !lib.has(k)) lib.set(k, e); }
  const links = new Map<string, any>((current.confirmedLinks || []).map((e: any) => [e.id, e]));
  for (const e of existing?.confirmedLinks || []) { const c = links.get(e?.id); if (e?.id && (!c || (e.updatedAt || '') > (c.updatedAt || ''))) links.set(e.id, e); }
  return { ...current, priceDatabase: db.priceDatabase, supplierQuotes: db.supplierQuotes, materials: db.materials, notes, descriptionLibrary: [...lib.values()], confirmedLinks: [...links.values()], tombstones: tomb, report: db.report };
}

/* ── tombstones ── */
/** Union of two tombstone sets. Anything still present on this device is not "deleted", so it is dropped from the set. */
export function mergeTombstones(a: Tombstones, b: Partial<Tombstones> | undefined, present: Partial<Record<Kind, Set<string>>> = {}): Tombstones {
  const out = emptyTombstones();
  for (const k of ['price', 'quote', 'material', 'note'] as Kind[]) {
    for (const [id, at] of Object.entries({ ...(b?.[k] || {}), ...(a[k] || {}) })) {
      if (present[k]?.has(id)) continue;
      out[k][id] = (a[k]?.[id] && b?.[k]?.[id]) ? (ms(a[k][id]) <= ms(b[k]![id]) ? a[k][id] : b[k]![id]) : (a[k]?.[id] || b?.[k]?.[id] || at);
    }
  }
  return out;
}

export interface IdSnapshot { price: Set<string>; quote: Set<string>; material: Set<string> }
export const idsOf = (s: { priceDatabase?: Rec[]; supplierQuotes?: Rec[]; materials?: Rec[] } | null | undefined): IdSnapshot => ({
  price: new Set((s?.priceDatabase || []).map(r => r.id)),
  quote: new Set((s?.supplierQuotes || []).map(r => r.id)),
  material: new Set((s?.materials || []).map(r => r.id)),
});

/**
 * Compare the ids before and after an edit. Ids that disappeared were deleted by you -> remember them.
 * Ids that came back (undo, restore from the bin) stop being "deleted".
 * A sudden mass disappearance (a blank/corrupt state, "start again") is NOT remembered, so a backup can always bring it back.
 */
export const BULK_LIMIT = 10;
export function applyRemovals(t: Tombstones, prev: IdSnapshot, next: IdSnapshot, now = new Date().toISOString()): { tomb: Tombstones; changed: boolean } {
  const tomb: Tombstones = { price: { ...t.price }, quote: { ...t.quote }, material: { ...t.material }, note: { ...t.note } };
  let changed = false;
  for (const k of ['price', 'quote', 'material'] as const) {
    const gone = [...prev[k]].filter(id => !next[k].has(id));
    const bulk = gone.length >= BULK_LIMIT && gone.length >= prev[k].size * 0.2;
    if (!bulk) for (const id of gone) if (!tomb[k][id]) { tomb[k][id] = now; changed = true; }
    for (const id of next[k]) if (tomb[k][id]) { delete tomb[k][id]; changed = true; }
  }
  return { tomb, changed };
}

export function applyNoteRemovals(t: Tombstones, prevTexts: string[], nextTexts: string[], now = new Date().toISOString()) {
  const tomb: Tombstones = { ...t, note: { ...t.note } };
  const next = new Set(nextTexts.map(noteKey)); let changed = false;
  const gone = prevTexts.map(noteKey).filter(k => k && !next.has(k));
  if (!(gone.length >= BULK_LIMIT && gone.length >= prevTexts.length * 0.2)) for (const k of gone) if (!tomb.note[k]) { tomb.note[k] = now; changed = true; }
  for (const k of next) if (tomb.note[k]) { delete tomb.note[k]; changed = true; }
  return { tomb, changed };
}

/* ── storage (kv, so it survives updates and is part of every export) ── */
const KEY = 'wxp_tombstones_v1';
export function getTombstones(): Tombstones {
  try { const r = JSON.parse(kv.getItem(KEY) || 'null'); return { ...emptyTombstones(), ...(r || {}) }; } catch { return emptyTombstones(); }
}
export function saveTombstones(t: Tombstones) { kv.setItem(KEY, JSON.stringify(t)); }

/** One-shot switch used by the Restore dialog: "also bring back things I deleted". */
let ignoreOnce = false;
export const setIgnoreDeletionsOnce = (v: boolean) => { ignoreOnce = v; };
export const peekIgnoreDeletions = () => ignoreOnce;
export const takeIgnoreDeletions = () => { const v = ignoreOnce; ignoreOnce = false; return v; };
