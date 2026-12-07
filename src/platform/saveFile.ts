/**
 * The wXp save file.
 *
 * Think of it as a game save: the APP stays the app (its code, help guide and version history come from the app itself),
 * and the FILE holds only what is yours - projects, the database (price database, quotes, materials, notes, description
 * library, confirmed links, deletion marks) and the small amount of project settings kept with the current project.
 *
 *   - the database is stored ONCE (top level), never copied into every project or into the session
 *   - the app's own version history and undo log are left out; restoring a file can never change the app's history
 *   - old files (Zite era or 5.x) are converted by exactly the same function (schema 1 -> 2 in schema.ts)
 */
import { emptyTombstones, mergeDatabase, mergeMaterial } from './rollover';

type Obj = Record<string, any>;
const DB_KEYS = ['priceDatabase', 'supplierQuotes', 'materials'] as const;
/** Parts of a saved project / session that belong to the app, not to you, or that are stored once at the top. */
// viewMode belongs to the device (computer or phone), never to the file, so a save file never changes the layout.
const APP_OWNED = [...DB_KEYS, 'versionHistory', 'changeLog', 'viewMode'] as const;
/** Diagnostics and scratch data that do not belong in a save file. */
const DROPPED_TOP = ['errorLog', 'ideaStates', 'searchHistory', 'searchPriority', 'calculator'] as const;

const omit = (o: Obj | undefined, keys: readonly string[]) => { if (!o || typeof o !== 'object') return o; const r = { ...o }; for (const k of keys) delete r[k]; return r; };

/** Folds records that share an id into one (first one wins, aliases/links are added up for materials). */
export function dedupeById<T extends Obj>(list: T[] | undefined, merge?: (a: T, b: T) => T): T[] {
  const m = new Map<string, T>(); const out: string[] = [];
  for (const r of list || []) {
    if (!r || r.id == null) continue;
    if (m.has(r.id)) { if (merge) m.set(r.id, merge(m.get(r.id)!, r)); } else { m.set(r.id, r); out.push(r.id); }
  }
  return out.map(id => m.get(id)!);
}

export const SAVE_KIND = 'wxp-save';

/** Turns any wXp export (any age) into the slim save-file shape. Idempotent. */
export function toSaveFile(d: Obj): Obj {
  const pick = (k: string) => (Array.isArray(d[k]) && d[k].length ? d[k] : Array.isArray(d.session?.[k]) ? d.session[k] : []);
  const out: Obj = { ...d };
  for (const k of DROPPED_TOP) delete out[k];
  out.kind = SAVE_KIND;
  let db: Obj = { priceDatabase: dedupeById(pick('priceDatabase')), supplierQuotes: dedupeById(pick('supplierQuotes')), materials: dedupeById(pick('materials'), mergeMaterial as any) };
  // Old files kept a copy of the database inside the session and every project. Anything that only lives in one of
  // those copies is folded into the single database first, so slimming the file can never lose a price or material.
  const tomb = { ...emptyTombstones(), ...(d.tombstones || {}) };
  for (const s of [d.session, ...(d.projects || []).map((p: Obj) => p?.state)]) {
    if (s && DB_KEYS.some(k => Array.isArray(s[k]) && s[k].length)) db = mergeDatabase(db, s, tomb);
  }
  out.priceDatabase = db.priceDatabase; out.supplierQuotes = db.supplierQuotes; out.materials = db.materials;
  out.session = omit(d.session, APP_OWNED);
  out.projects = (d.projects || []).map((p: Obj) => ({ ...p, state: omit(p.state, APP_OWNED) }));
  return out;
}
