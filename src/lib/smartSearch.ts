/** Smart, forgiving search shared by Ctrl+K and the Quotes page.
 *  Words match in any order, ignore case/punctuation, allow light typos and plurals,
 *  sizes match however they're written (100x50 = 100 x 50 = 100×50) and amounts with or without K / commas. */

/** Lowercase, unify sizes (100 x 50 / 100×50 → 100x50), strip punctuation */
export function normalize(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/×/g, 'x')
    .replace(/(\d)\s*[x*]\s*(?=\d)/g, '$1x')
    .replace(/[^a-z0-9.x\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const stem = (w: string) => w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '') : w;

/** Split a query into words (sizes kept together) */
export function queryWords(q: string): string[] {
  return normalize(q).split(' ').filter(Boolean);
}

function within1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function amountMatch(word: string, list: number[]): boolean {
  const w = word.replace(/^k/, '').replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(w)) return false;
  const q = Number(w);
  return list.some(n => Math.abs(n - q) < 0.005 || String(n).startsWith(w) || n.toFixed(2).startsWith(w));
}

/** 3 = exact/prefix word, 2 = inside a word or plural, 1 = typo, 0 = no match */
function wordScore(w: string, text: string, tokens: string[], nums: number[]): number {
  if (tokens.some(t => t.startsWith(w))) return 3;
  if (amountMatch(w, nums)) return 3;
  const sw = stem(w);
  if (tokens.some(t => stem(t) === sw || t.startsWith(sw))) return 2.5;
  if (w.length >= 2 && text.includes(w)) return 2;
  if (w.length >= 4 && tokens.some(t => within1(sw, stem(t)) || within1(w, t.slice(0, w.length)))) return 1;
  return 0;
}

export interface Prepared { text: string; tokens: string[]; nums: number[] }
export const prepare = (text: string, nums: number[] = []): Prepared => {
  const t = normalize(text);
  return { text: t, tokens: t.split(' '), nums };
};

/** Score a record. 0 = hide. Higher = better; partial matches (some words) score low but still count. */
export function scoreMatch(q: string, p: Prepared): number {
  const words = queryWords(q);
  if (!words.length) return 1;
  const phrase = words.join(' ');
  let total = 0, hits = 0;
  for (const w of words) { const s = wordScore(w, p.text, p.tokens, p.nums); if (s) { hits++; total += s; } }
  if (hits === 0) return 0;
  const all = hits === words.length;
  // Partial matches only count when most of a long query matched
  if (!all && (words.length < 3 || hits / words.length < 0.6)) return 0;
  let score = total;
  if (all) score += 20;
  if (words.length > 1 && p.text.includes(phrase)) score += 40;
  if (p.text.startsWith(phrase)) score += 10;
  return score;
}

/** Whether any typed word was an amount (for the Amounts chip) */
export function hasAmountHit(q: string, nums: number[]): boolean {
  return queryWords(q).some(w => amountMatch(w, nums));
}

/** Parts of `text` to highlight for query `q` (simple substring per word, case-insensitive) */
export function highlightParts(text: string, q: string): { s: string; hit: boolean }[] {
  const words = (q || '').toLowerCase().split(/[\s,]+/).map(w => w.replace(/[^a-z0-9.×x]/g, '')).filter(w => w.length >= 2);
  if (!words.length || !text) return [{ s: text, hit: false }];
  const esc = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/x/g, '\\s*[x×*]\\s*'));
  const re = new RegExp(`(${esc.join('|')})`, 'gi');
  return text.split(re).map((s, i) => ({ s, hit: i % 2 === 1 })).filter(p => p.s);
}
