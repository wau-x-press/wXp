import { AppState, EstimateItem, IMPERIAL_SIZE_MAP, isTimberItem } from '../types';

/** Title + explanation used on screen, in Print Preview and in the Final Package. */
export const CUT_LIST_TITLE = 'Timber Cut List — for Sawmill or Hardware Order';
export const CUT_LIST_NOTE =
  'This is the list to order from. Same size and length pieces from the schedule above are added together — give it to the local sawmill to cut, or to the hardware to order.';
export const SCHEDULE_NOTE =
  'Timber schedule — information only, taken from the Materials List / BOQ. Use the Cut List below to order.';

export interface CutPiece {
  key: string;
  size: string;      // "75×50mm"
  imperial: string;  // "3×2"
  length: string;    // "3.0m"
  qty: number;
  calcQty: number;   // before any manual change
  edited: boolean;
  uses: string[];
  usedFor: string;   // "Studs, Noggings"
}

/** Short "what it's for" word from an item description, for the cut list. */
export function useOf(desc: string): string {
  // Full item name from the BOQ, minus any size/length text already shown in other columns.
  const name = desc
    .replace(/\d+(?:\.\d+)?\s*(?:mm)?\s*[x×]\s*\d+(?:\.\d+)?\s*(?:mm)?(?:\s*[x×]\s*\d+(?:\.\d+)?\s*m)?/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*m\b(?!m)/gi, ' ')
    .replace(/\(\s*\)|\s+[-–—,]\s*$/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/[-–—,:]+$/, '')
    .trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
}

const FRAC: Record<number, string> = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' };
function toInches(mm: number): string {
  const q = Math.round((mm / 25.4) * 4) / 4;
  const whole = Math.floor(q);
  const f = FRAC[q - whole] ?? '';
  return `${whole || (f ? '' : '0')}${f}`;
}

/** Cross-section like "75×50mm" from "75x50mm", "25mm x 25mm X 3M", "75×50mm / 3.0m". */
export function timberSection(size: string): { size: string; rest: string } | null {
  const m = size.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:mm)?/i);
  if (!m) return null;
  return { size: `${m[1]}×${m[2]}mm`, rest: size.slice((m.index || 0) + m[0].length) };
}

export function normLength(len: string | undefined): string | null {
  if (!len) return null;
  const n = parseFloat(len);
  return isFinite(n) && n > 0 ? `${n.toFixed(1)}m` : null;
}

/** Size shown in the size dropdown — falls back to the raw text. */
export function displayTimberSize(size: string): string {
  return timberSection(size)?.size ?? size;
}

/**
 * Length for a timber row: a length the user picked on the Timber tab wins,
 * then a length written in the material size ("… X 2.4M"), then the row's length, then 2.4m.
 */
export function timberLengthOf(item: EstimateItem): string {
  const picked = normLength(item.overrides?.timberLength as string | undefined);
  if (picked) return picked;
  const rest = timberSection(item.size)?.rest ?? '';
  const inSize = rest.match(/(\d+(?:\.\d+)?)\s*m(?!m)\b/i);
  if (inSize) return normLength(inSize[1])!;
  return normLength(item.timberLength) || '2.4m';
}

export function imperialOf(size: string): string {
  if (IMPERIAL_SIZE_MAP[size]) return IMPERIAL_SIZE_MAP[size];
  const m = size.match(/(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)mm/);
  return m ? `${toInches(+m[1])}×${toInches(+m[2])}` : '—';
}

/** Turned-on timber rows with qty, by category. */
export function timberGroups(state: AppState, includeOff = false) {
  return state.categories
    .map(cat => ({ id: cat.id, label: cat.label, items: cat.items.filter(it => isTimberItem(it) && (includeOff || (it.enabled && it.qty > 0))) }))
    .filter(g => g.items.length > 0);
}

export function buildCutList(state: AppState): CutPiece[] {
  const map = new Map<string, CutPiece>();
  timberGroups(state).forEach(g => g.items.forEach(it => {
    const size = displayTimberSize(it.size);
    const length = timberLengthOf(it);
    const key = `${size}|${length}`;
    const use = useOf(it.description);
    const e = map.get(key);
    if (e) { e.calcQty += it.qty; if (use && !e.uses.includes(use)) e.uses.push(use); }
    else map.set(key, { key, size, imperial: imperialOf(size), length, qty: 0, calcQty: it.qty, edited: false, uses: use ? [use] : [], usedFor: '' });
  }));
  map.forEach(p => { p.usedFor = p.uses.join("; ") || '—'; });
  const ov = state.timberCutOverrides || {};
  const out = [...map.values()];
  out.forEach(p => {
    p.calcQty = Math.round(p.calcQty * 100) / 100;
    p.edited = ov[p.key] !== undefined && ov[p.key] !== p.calcQty;
    p.qty = p.edited ? ov[p.key] : p.calcQty;
  });
  const dims = (s: string) => (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  return out.sort((a, b) => {
    const [a1 = 0, a2 = 0] = dims(a.size); const [b1 = 0, b2 = 0] = dims(b.size);
    return a1 - b1 || a2 - b2 || parseFloat(a.length) - parseFloat(b.length);
  });
}
