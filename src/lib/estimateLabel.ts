// v3.66 — readable labels for estimated price entries + de-duplication of identical prices.
import { PriceEntry, Material, CURRENCY_FORMAT, normalizeSize } from '../types';

/** Loose key: case-insensitive, ignores / × x - and spaces (c/s = cs, 38x12 = 38×12). */
export function looseKey(s: string): string {
  return (s || '').toLowerCase().replace(/(\d)\s*[x×*]\s*(?=\d)/g, '$1x').replace(/[\s/\\\-_.,()×]+/g, '');
}

const SECTION_RE = /(\d{2,3})\s*(?:mm)?\s*[x×X*]\s*(\d{2,3})(?!\s*\d)/;
export function sectionOf(t?: string): string {
  const m = (t || '').match(SECTION_RE);
  return m ? `${m[1]}×${m[2]}` : '';
}
function firstSection(...texts: (string | undefined)[]): string {
  for (const t of texts) { const s = sectionOf(t); if (s) return s; }
  return '';
}
/** Length in metres from "3.3m", "X 3.3M", "/3.0 Mtr", "@ 3M". */
function lengthOf(t?: string): number | null {
  const m = (t || '').match(/(\d+(?:\.\d+)?)\s*(?:m|mtr|mtrs|metre|meter)s?\b/i);
  return m ? parseFloat(m[1]) : null;
}
function only<T>(arr: T[]): T | '' {
  const u = [...new Set(arr.filter(Boolean))];
  return u.length === 1 ? u[0] : '';
}

export function materialOfEntry(entryId: string, materials?: Material[]): Material | undefined {
  return materials?.find(m => m.priceEntryIds.includes(entryId));
}

export interface EstimateInfo {
  section: string;
  sizeLabel: string;
  sectionUnknown: boolean;
  sourceUnknown: boolean;
  origin: string;
  trace: string;
}

export function estimateInfo(entry: PriceEntry, db: PriceEntry[] = [], materials: Material[] = [], mat?: Material): EstimateInfo {
  const a = entry.autoCalc;
  const src = a?.sourceEntryId ? db.find(d => d.id === a.sourceEntryId) : undefined;
  const material = mat || materialOfEntry(entry.id, materials);
  const len = lengthOf(entry.size) ?? lengthOf(a?.targetSize) ?? lengthOf(entry.description);

  let section = firstSection(a?.targetSize, entry.size, entry.description, src?.size, src?.description, a?.sourceLabel);

  // Material's size list: sizes with a section that match this entry's length, else the material's only section.
  if (!section && material) {
    const sized = material.sizeAliases.map(s => s.label).filter(l => sectionOf(l));
    const sameLen = len != null ? sized.filter(l => lengthOf(l) === len) : [];
    section = only(sameLen.map(sectionOf)) || only(sized.map(sectionOf)) || firstSection(material.name, ...material.descriptionAliases.map(d => d.label));
  }
  // Sibling real-quote entries in the same material, same quote + supplier.
  if (!section && material) {
    const sibs = material.priceEntryIds
      .map(id => db.find(e => e.id === id))
      .filter((e): e is PriceEntry => !!e && !e.isEstimate && e.quoteRef === entry.quoteRef && e.supplierName === entry.supplierName);
    section = only(sibs.map(e => firstSection(e.size, e.description)));
  }

  const lenLabel = len != null ? `${len}m` : (entry.size && !sectionOf(entry.size) ? entry.size : '');
  const sizeLabel = [section, lenLabel].filter(Boolean).join(' · ') || entry.size || '—';

  const how = a?.method === 'smart-scale' ? `scaled by ${a.scaleMode || 'size'}${a.scaleFactor ? ` ×${a.scaleFactor.toFixed(2)}` : ''}`
    : a?.method === 'size-scale' ? 'scaled by size'
    : a?.method === 'supplier-ratio' ? 'supplier ratio'
    : a?.method === 'manual' ? 'manual estimate' : 'method unknown';
  const fromText = src ? `${src.description}${src.size ? ` ${src.size}` : ''} @ ${CURRENCY_FORMAT(src.rate)}` : a?.sourceLabel || 'unknown source';
  const parts = [`Est. from ${fromText}`, how];
  if (a?.marginPct) parts.push(`+${a.marginPct}%`);
  if (a?.createdAt) parts.push(a.createdAt.slice(0, 10));
  const origin = parts.join(' · ');
  const trace = [
    `${entry.description} — ${sizeLabel}${section ? '' : ' (section unknown)'}`,
    origin,
    src ? `Source: ${src.supplierName} · ${src.quoteRef} · ${src.quoteDate || ''}` : '',
    a?.baseRate ? `Base rate ${CURRENCY_FORMAT(a.baseRate)}${a.packQty > 1 ? ` per ${a.packType} of ${a.packQty}` : ''}` : '',
    material ? `Material: ${material.name} · ${material.group}` : '',
  ].filter(Boolean).join('\n');
  return { section, sizeLabel, sectionUnknown: !section, sourceUnknown: !src && !a?.sourceLabel, origin, trace };
}

/** Key used to collapse identical prices from different quotes. */
export function dupKey(e: PriceEntry): string {
  return [looseKey(e.description), normalizeSize(e.size || ''), (e.unit || '').toLowerCase(), (e.supplierName || '').toLowerCase().trim(), e.rate.toFixed(2), e.isEstimate ? 'E' : 'R'].join('|');
}

/**
 * Collapse identical prices: keeps the first occurrence's position but swaps in the newest entry,
 * and returns the others so the row can say "also in N other quotes".
 */
export function dedupeByPrice<T extends { entry: PriceEntry }>(items: T[], skipIds: Set<string> = new Set()): (T & { others: PriceEntry[] })[] {
  const out: (T & { others: PriceEntry[] })[] = [];
  const byKey = new Map<string, T & { others: PriceEntry[] }>();
  const seenIds = new Set(skipIds);
  for (const it of items) {
    if (seenIds.has(it.entry.id)) continue;
    seenIds.add(it.entry.id);
    const k = dupKey(it.entry);
    const prev = byKey.get(k);
    if (!prev) { const row = { ...it, others: [] as PriceEntry[] }; byKey.set(k, row); out.push(row); continue; }
    if ((it.entry.quoteDate || '') > (prev.entry.quoteDate || '')) {
      prev.others.push(prev.entry);
      Object.assign(prev, { ...it, others: prev.others });
    } else prev.others.push(it.entry);
  }
  return out;
}
