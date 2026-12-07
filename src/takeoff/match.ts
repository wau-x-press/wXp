/**
 * Price matching for take-off rows. The BOQ's normal matcher looks for a material by name; take-off
 * rows use plain trade names ("Wall studs", "Roof sheets") with the size beside them, so this adds:
 *   1. timber by cross-section AND stock length (75×50 × 3 m ↔ "DAR 75 X 50 / 3.0 Mtr"), and
 *   2. a word match against price entries (description + size), accepted only when it is clear.
 * The result is a price entry, so the BOQ row keeps following that entry's rate (rateSource).
 */
import { Category, EstimateItem, Material, PriceEntry, crossReferenceItems } from '../types';

const STOP = new Set(['and', 'the', 'of', 'with', 'for', 'per', 'to', 'in', 'on', 'at', 'each', 'set', 'all', 'from', 'by', 'or', 'a', 'x', 'm', 'mm', 'mtr', 'no', 'pcs', 'pc', 'ea', 'pce', 'item', 'lengths', 'length', 'hand', 'machine', 'supply', 'fix', 'install']);

/** Timber-style dimensions: 75×50 × 3 m, 75 X 50 / 3.0 Mtr, 75MM X 50MM X 3.0M */
export function timberDims(s: string): { a: number; b: number; len?: number } | null {
  const t = s.toLowerCase().replace(/[×*]/g, 'x');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*x\s*(\d+(?:\.\d+)?)\s*(?:mm)?(?:\s*(?:x|\/)\s*(\d+(?:\.\d+)?)\s*(?:m\b|mtr|m\)|m$|m\s))?/);
  if (!m) return null;
  const a = +m[1], b = +m[2];
  if (!(a >= 10 && b >= 10)) return null; // not timber (e.g. 2.4 x 1.2 sheets)
  const len = m[3] ? +m[3] : undefined;
  return { a, b, len: len && len < 20 ? len : undefined };
}

const stem = (w: string) => w.replace(/(ings|ing|es|s)$/, '');
function words(s: string): string[] {
  return Array.from(new Set(s.toLowerCase().replace(/[×*]/g, ' ').split(/[^a-z0-9.]+/).filter(w => w && !STOP.has(w) && !/^\d+(\.\d+)?$/.test(w) && w.length > 1).map(stem)));
}
const numsOf = (s: string) => new Set((s.toLowerCase().match(/\d+(?:\.\d+)?/g) || []).map(n => String(+n)));
const same = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));

/** Words that mark a small part of something (a gutter clip is not a gutter). */
const ACCESSORY = /\b(clips?|brackets?|end ?stops?|stop ends?|joiners?|outlets?|caps?|saddles?|screws?|nails?|tapes?|adaptors?|connectors?|spacers?|tinting|charges?|sealants?|silicone|selleys|glue|adhesives?|primers?|fillers?)\b/i;

const PACK = /\b(?:bx|px|pk|ctn)\s*\d+|\d+\s*pcs?\s*\/\s*ctn|\bbox of\b|\bper box\b|\bcarton\b/i;

const TIMBER_WORDS = /\b(dar|dr|hardwood|timber|rough|sawn|dressed|c\/s|h3|h2|pine|kwila|ws|sk|sq)\b/i;

/** Best price entry for a take-off row, or null when nothing matches clearly. */
export function matchPriceEntry(desc: string, size: string, db: PriceEntry[], unit = ''): PriceEntry | null {
  const priced = db.filter(p => p.rate > 0);
  const td = timberDims(size);
  if (td && td.len) {
    const hits = priced.filter(p => {
      const d = timberDims(`${p.description} ${p.size || ''}`) || timberDims(p.size || '');
      return d && d.len !== undefined && Math.abs(d.len - td.len!) < 0.051 && ((d.a === td.a && d.b === td.b) || (d.a === td.b && d.b === td.a)) && TIMBER_WORDS.test(`${p.description} ${p.size || ''}`);
    });
    if (hits.length) return hits.reduce((x, y) => (y.rate < x.rate ? y : x));
  }
  const ours = words(`${desc} ${size}`);
  const ourDesc = words(desc.replace(/\([^)]*\)/g, ' '));
  if (!ourDesc.length) return null;
  const ourNums = numsOf(size);
  const ourAllNums = numsOf(`${desc} ${size}`);
  const ourAcc = ACCESSORY.test(desc);
  let best: { p: PriceEntry; score: number } | null = null;
  for (const p of priced) {
    const text = `${p.description} ${p.size || ''}`;
    const theirs = words(text);
    const sharedDesc = ourDesc.filter(w => theirs.some(t => same(w, t))).length;
    if (!sharedDesc) continue;
    const shared = ours.filter(w => theirs.some(t => same(w, t))).length;
    const theirNums = numsOf(text);
    const numHits = [...ourAllNums].filter(n => theirNums.has(n)).length;
    const sizeHits = [...ourNums].filter(n => theirNums.has(n)).length;
    const needed = Math.min(2, ourDesc.length);
    if (sharedDesc < needed && !(sharedDesc >= 1 && numHits >= 2)) continue;
    const lenMismatch = ourNums.size > 0 && theirNums.size > 0 && sizeHits === 0 ? 0.5 : 0;
    // A box or carton price can't be used for a count of single pieces.
    const pack = unit === 'no' && PACK.test(text) ? 0.6 : 0;
    const accessory = !ourAcc && ACCESSORY.test(p.description) ? 0.6 : 0;
    const score = shared / ours.length + 0.15 * numHits - lenMismatch - accessory - pack - 0.02 * Math.max(0, theirs.length - shared);
    if (score < 0.5) continue;
    if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && p.rate < best.p.rate)) best = { p, score };
  }
  return best?.p ?? null;
}

/** A material whose name (or alias) appears in the description as whole words, ignoring words in brackets
 *  ("Deadlock (external doors)" → Deadlock; "Gate (frame, mesh, hinges)" → nothing). */
export function looseMaterial(desc: string, materials: Material[]): Material | null {
  const main = ` ${desc.replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const stemmed = (x: string) => x.split(' ').map(stem).join(' ');
  const hay = ` ${stemmed(main.trim())} `;
  let best: { m: Material; len: number } | null = null;
  for (const m of materials) {
    for (const label of [m.name, ...m.descriptionAliases.map(a => a.label)]) {
      const n = norm(label);
      if (n.length < 4) continue;
      if (hay.includes(` ${stemmed(n)} `) && (!best || n.length > best.len)) best = { m, len: n.length };
    }
  }
  return best?.m ?? null;
}

/** Link take-off BOQ items to prices: an exact material name/alias first, then matchPriceEntry, then the
 *  BOQ's normal (looser) name matcher. */
export function priceTakeoffItems(cats: Category[], materials: Material[], db: PriceEntry[]): Category[] {
  const exactName = (d: string) => { const l = d.toLowerCase().trim(); return materials.some(m => m.name.toLowerCase() === l || m.descriptionAliases.some(a => a.label.toLowerCase() === l)); };
  const xref = (it: EstimateItem) => crossReferenceItems([{ id: 'x', label: 'x', items: [it] }], materials, db).categories[0].items[0];
  return cats.map(c => ({
    ...c,
    items: c.items.map(it => {
      if (!it.takeoffKey || it.overrides?.rateOverridden) return xref(it);
      if (exactName(it.description)) return xref(it);
      const p = matchPriceEntry(it.description, it.size || '', db, it.unit);
      if (!p) {
        // Looser name match, but never on words in brackets ("Gate (frame, mesh, hinges)" is not "Hinges").
        const mat = looseMaterial(it.description, materials);
        if (!mat) return { ...it, unlinked: true };
        const r = xref({ ...it, description: mat.name });
        return { ...r, description: it.description };
      }
      const mat = materials.find(m => m.priceEntryIds.includes(p.id));
      const rateSource = { priceEntryId: p.id, supplierName: p.supplierName, quoteRef: p.quoteRef };
      const next: EstimateItem = { ...it, rate: p.rate, rateSource, unlinked: false, materialId: mat?.id ?? it.materialId, overrides: { ...it.overrides, rate: p.rate, rateSource, ...(mat ? { materialId: mat.id } : {}) } };
      return next;
    }),
  }));
}
