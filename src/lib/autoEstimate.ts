import { PriceEntry, AutoCalcInfo, generateKeywords } from '../types';

export const AUTO_STALE_DAYS = 90;
export const OPEN_ESTIMATE_EVENT = 'wxp:estimate-entry';

/** Ask the Price Database to open the estimate dialog for an entry. */
export function openEstimateFor(entryId?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_ESTIMATE_EVENT, { detail: { entryId } }));
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const norm = (s: string) => (s || '').trim().toLowerCase();

/** First number in a size string (e.g. "610mm x 5mm" → 610) */
export function primarySize(s: string): number | null {
  const m = (s || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

/** Detects pieces per carton/box from a description or size ("32PCS/CTN" → 32) */
export function detectPackQty(e: PriceEntry): number {
  const text = `${e.description} ${e.size}`;
  const m = text.match(/(\d+)\s*(?:pcs|pce|pc|pieces|nos)\s*(?:\/|per)?\s*(?:ctn|carton|box|pkt)?/i);
  return m ? Math.max(1, parseInt(m[1], 10)) : 1;
}

const STOP = new Set(['mm', 'x', 'pcs', 'ctn', 'pce', 'the', 'and', '-']);
function tokens(s: string): Set<string> {
  return new Set(norm(s).split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t)));
}
export function descSimilarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  A.forEach(t => { if (B.has(t)) hit++; });
  return hit / Math.min(A.size, B.size);
}

function sizesMatch(a: string, b: string): boolean {
  const x = primarySize(a), y = primarySize(b);
  if (x === null || y === null) return norm(a) === norm(b);
  return Math.abs(x - y) / Math.max(x, y) <= 0.05;
}

export interface EstimateInput {
  source?: PriceEntry;
  targetSize: string;
  targetSupplier: string;
  packType: 'piece' | 'carton';
  packQty: number;
  marginOn: boolean;
  marginPct: number;
  /** Smart scaling (optional) */
  scaleMode?: ScaleMode;
  srcMeasure?: number;
  tgtMeasure?: number;
  /** When > 0, overrides tgt/src (base rate × factor) */
  manualFactor?: number;
}

// ─── Smart scaling: sizes of any shape ───────────────────────────────
export type ScaleMode = 'length' | 'area' | 'section' | 'volume' | 'weight' | 'count';
export const SCALE_MODES: { id: ScaleMode; label: string; hint: string; unit: string }[] = [
  { id: 'length', label: 'Length / size', hint: 'Timber length, pipe, nails, spacers, louvres — longest size', unit: 'mm' },
  { id: 'area', label: 'Area', hint: 'Sheets, glass, mesh, tiles, boards — two biggest sizes', unit: 'm²' },
  { id: 'section', label: 'Cross-section', hint: 'Timber section (100×50 vs 150×50) — two smallest sizes', unit: 'mm²' },
  { id: 'volume', label: 'Volume', hint: 'Paint, cement, sand, concrete — litres or all sizes multiplied', unit: 'L' },
  { id: 'weight', label: 'Weight', hint: 'Bags and boxes sold by kg', unit: 'kg' },
  { id: 'count', label: 'Same per piece', hint: 'Price per piece stays the same — only pack size changes', unit: 'pc' },
];

export interface ParsedSize { dims: number[]; litres?: number; kg?: number }
const LEN_UNIT: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, ft: 304.8, "'": 304.8 };

/** Parses "100x50mm", "2.4m x 1.2m", "610mm x 5mm", "75mm", "20L", "25kg", "1/2in" into mm dims / litres / kg. */
export function parseSize(raw: string): ParsedSize {
  let s = (raw || '').toLowerCase().replace(/,/g, '').replace(/×|\*/g, 'x');
  s = s.replace(/\d+\s*(?:pcs|pce|pc|pieces|nos)\b(\s*(?:\/|per)\s*(?:ctn|carton|box|pkt))?/g, ' ');
  s = s.replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => String(parseInt(a) / parseInt(b)));
  const out: ParsedSize = { dims: [] };
  const lit = s.match(/(\d+(?:\.\d+)?)\s*(ml|l|lt|ltr|litres?|liters?)\b/);
  if (lit) out.litres = parseFloat(lit[1]) / (lit[2] === 'ml' ? 1000 : 1);
  const kg = s.match(/(\d+(?:\.\d+)?)\s*(kg|g)\b/);
  if (kg) out.kg = parseFloat(kg[1]) / (kg[2] === 'g' ? 1000 : 1);
  const lenPart = s.replace(/(\d+(?:\.\d+)?)\s*(ml|l|lt|ltr|litres?|liters?|kg|g)\b/g, ' ');
  const re = /(\d+(?:\.\d+)?)\s*(mm|cm|m|in|ft|"|')?/g;
  const found: { v: number; u?: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(lenPart))) found.push({ v: parseFloat(m[1]), u: m[2] });
  // Unitless numbers take the next stated unit ("100x50mm"), else the last one, else mm
  for (let k = 0; k < found.length; k++) {
    const u = found[k].u ?? found.slice(k + 1).find(f => f.u)?.u ?? found.slice(0, k).reverse().find(f => f.u)?.u ?? 'mm';
    out.dims.push(found[k].v * (LEN_UNIT[u] ?? 1));
  }
  return out;
}

/** Guess how a material should be scaled from its name, unit and size. */
export function detectScaleMode(desc: string, unit: string, size: string): ScaleMode {
  const t = `${desc} ${unit}`.toLowerCase();
  const p = parseSize(`${size} ${size ? '' : desc}`);
  if (p.litres || /\b(paint|primer|sealer|cement|sand|gravel|aggregate|concrete|mortar|grout)\b/.test(t)) return p.litres || !p.kg ? 'volume' : 'weight';
  if (p.kg) return 'weight';
  if (/\b(m2|sqm|sheet|ply|plywood|glass|mesh|tile|board|panel|gyprock|plasterboard|roofing|iron|insulation|vinyl|carpet|lining|fibro)\b/.test(t)) return p.dims.length >= 2 ? 'area' : 'length';
  if (/\b(timber|pine|hardwood|kwila|stud|joist|rafter|batten|purlin|bearer|treated|f7|f17|h3|h4|dressed|rough sawn)\b/.test(t) && p.dims.length >= 2) return 'section';
  return 'length';
}

/** The single number compared for a mode (mm, m², mm², L, kg). */
export function measureFor(mode: ScaleMode, p: ParsedSize): number | null {
  const d = [...p.dims].sort((a, b) => b - a);
  switch (mode) {
    case 'length': return d[0] ?? null;
    case 'area': return d.length >= 2 ? (d[0] * d[1]) / 1e6 : null;
    case 'section': return d.length >= 2 ? d[d.length - 1] * d[d.length - 2] : null;
    case 'volume': return p.litres ?? (d.length >= 3 ? (d[0] * d[1] * d[2]) / 1e6 : null);
    case 'weight': return p.kg ?? null;
    case 'count': return 1;
  }
}

/** Method 0: smart scale by length / area / section / volume / weight / count, or a manual factor. */
export function smartScaleOption(i: EstimateInput): EstimateOption | null {
  const src = i.source;
  if (!src || src.rate <= 0 || !i.scaleMode) return null;
  const mode = SCALE_MODES.find(m => m.id === i.scaleMode)!;
  const useManual = (i.manualFactor ?? 0) > 0;
  const from = i.srcMeasure ?? 0, to = i.tgtMeasure ?? 0;
  if (!useManual && i.scaleMode !== 'count' && !(from > 0 && to > 0)) return null;
  const factor = useManual ? i.manualFactor! : i.scaleMode === 'count' ? 1 : to / from;
  const srcPack = detectPackQty(src);
  const srcPiece = src.rate / srcPack;
  const perPiece = srcPiece * factor;
  const base = round2(packOut(perPiece, i));
  const fmt = (n: number) => `${+n.toFixed(4)}${mode.unit}`;
  const steps = [
    srcPack > 1 ? `Carton price ${K(src.rate)} ÷ ${srcPack} pcs = ${K(srcPiece)} per piece` : `Source price ${K(srcPiece)} per piece`,
    useManual ? `× your factor ${factor} = ${K(perPiece)} per piece`
      : i.scaleMode === 'count' ? `Same price per piece = ${K(perPiece)}`
      : `${mode.label}: ${K(srcPiece)} × ${fmt(to)} ÷ ${fmt(from)} (×${+factor.toFixed(4)}) = ${K(perPiece)} per piece`,
    ...tailSteps(perPiece, i),
  ];
  return { steps, method: 'smart-scale', label: useManual ? 'Base rate × my factor' : `Smart scale · ${mode.label}`,
    baseRate: base, rate: applyMargin(base, i), scaleMode: i.scaleMode, scaleFactor: +factor.toFixed(6),
    explain: `${src.supplierName} ${src.size || ''} K${src.rate}${srcPack > 1 ? ` ÷ ${srcPack} pcs` : ''} × ${+factor.toFixed(4)} (${useManual ? 'manual factor' : mode.label})${i.packType === 'carton' ? ` × ${i.packQty} pcs` : ''}` };
}

export interface EstimateOption {
  method: 'size-scale' | 'supplier-ratio' | 'smart-scale';
  label: string;
  explain: string;
  steps: string[];
  baseRate: number;
  rate: number;
  scaleMode?: ScaleMode;
  scaleFactor?: number;
}

const applyMargin = (rate: number, i: EstimateInput) => round2(i.marginOn ? rate * (1 + i.marginPct / 100) : rate);
const K = (n: number) => `K${n.toFixed(2)}`;
function tailSteps(perPiece: number, i: EstimateInput): string[] {
  const out: string[] = [];
  let r = perPiece;
  if (i.packType === 'carton') { r = perPiece * Math.max(1, i.packQty); out.push(`× ${i.packQty} pcs = ${K(r)} per carton`); }
  if (i.marginOn && i.marginPct) out.push(`+ ${i.marginPct}% margin = ${K(r * (1 + i.marginPct / 100))}`);
  return out;
}
const packOut = (perPiece: number, i: EstimateInput) => i.packType === 'carton' ? perPiece * Math.max(1, i.packQty) : perPiece;

/** Method 1: scale the source price by size. */
export function sizeScaleOption(i: EstimateInput): EstimateOption | null {
  const src = i.source;
  if (!src || src.rate <= 0) return null;
  const from = primarySize(src.size) ?? primarySize(src.description);
  const to = primarySize(i.targetSize);
  if (!from || !to) return null;
  const srcPack = detectPackQty(src);
  const perPiece = (src.rate / srcPack) * (to / from);
  const base = round2(packOut(perPiece, i));
  const srcPiece = src.rate / srcPack;
  const steps = [
    srcPack > 1 ? `Carton price ${K(src.rate)} ÷ ${srcPack} pcs = ${K(srcPiece)} per ${from}mm piece` : `Source price ${K(src.rate)} per ${from}mm piece`,
    `Scale to ${to}mm: ${K(srcPiece)} × ${to}/${from} = ${K(perPiece)} per piece`,
    ...tailSteps(perPiece, i),
  ];
  return { steps,
    method: 'size-scale', label: 'Scaled by size', baseRate: base, rate: applyMargin(base, i),
    explain: `${src.supplierName} ${src.size || ''} K${src.rate}${srcPack > 1 ? ` ÷ ${srcPack} pcs` : ''} × ${to}/${from}${i.packType === 'carton' ? ` × ${i.packQty} pcs` : ''}`,
  };
}

/** Average ratio target-supplier ÷ other-supplier over items they both sell. */
export function supplierRatio(db: PriceEntry[], target: string, other: string): { ratio: number; pairs: number } | null {
  const real = db.filter(p => !p.autoCalc && !p.isEstimate && p.rate > 0);
  const t = real.filter(p => norm(p.supplierName) === norm(target));
  const o = real.filter(p => norm(p.supplierName) === norm(other));
  const ratios: number[] = [];
  for (const a of t) {
    const b = o.find(x => sizesMatch(a.size, x.size) && descSimilarity(a.description, x.description) >= 0.6);
    if (b) ratios.push(a.rate / b.rate);
  }
  if (!ratios.length) return null;
  return { ratio: ratios.reduce((s, r) => s + r, 0) / ratios.length, pairs: ratios.length };
}

/** Method 2: another supplier's same-size price × supplier ratio. */
export function supplierRatioOption(db: PriceEntry[], i: EstimateInput): EstimateOption | null {
  const refDesc = i.source?.description || '';
  const candidates = db.filter(p => !p.autoCalc && !p.isEstimate && p.rate > 0
    && norm(p.supplierName) !== norm(i.targetSupplier)
    && sizesMatch(p.size || p.description, i.targetSize)
    && (!refDesc || descSimilarity(p.description, refDesc) >= 0.5));
  let best: EstimateOption | null = null;
  let bestPairs = 0;
  for (const c of candidates) {
    const r = supplierRatio(db, i.targetSupplier, c.supplierName);
    if (!r || r.pairs <= bestPairs) continue;
    bestPairs = r.pairs;
    const cPack = detectPackQty(c);
    const cPiece = c.rate / cPack;
    const perPiece = cPiece * r.ratio;
    const base = round2(packOut(perPiece, i));
    const steps = [
      cPack > 1 ? `${c.supplierName} carton ${K(c.rate)} ÷ ${cPack} pcs = ${K(cPiece)} per piece` : `${c.supplierName} price ${K(cPiece)} per piece`,
      `× ${r.ratio.toFixed(2)} (${i.targetSupplier} vs ${c.supplierName}, avg of ${r.pairs} shared item${r.pairs > 1 ? 's' : ''}) = ${K(perPiece)} per piece`,
      ...tailSteps(perPiece, i),
    ];
    best = { steps,
      method: 'supplier-ratio', label: `From ${c.supplierName}`, baseRate: base, rate: applyMargin(base, i),
      explain: `${c.supplierName} ${c.size} K${c.rate}${cPack > 1 ? ` ÷ ${cPack} pcs` : ''} × ${r.ratio.toFixed(2)} (avg over ${r.pairs} shared item${r.pairs > 1 ? 's' : ''})${i.packType === 'carton' ? ` × ${i.packQty} pcs` : ''}`,
    };
  }
  return best;
}

export function buildEstimatedEntry(i: EstimateInput, opt: { method: AutoCalcInfo['method']; rate: number; baseRate: number; scaleMode?: string; scaleFactor?: number }, description: string, unit: string, existing?: PriceEntry): PriceEntry {
  const size = i.targetSize.trim();
  const autoCalc: AutoCalcInfo = {
    method: opt.method, sourceEntryId: i.source?.id,
    ...(opt.scaleMode ? { scaleMode: opt.scaleMode, scaleFactor: opt.scaleFactor } : {}),
    sourceLabel: i.source ? `${i.source.description} ${i.source.size} (${i.source.supplierName})` : undefined,
    targetSize: size, targetSupplier: i.targetSupplier.trim(), packType: i.packType, packQty: i.packQty,
    marginPct: i.marginOn ? i.marginPct : 0, baseRate: opt.baseRate, createdAt: new Date().toISOString(),
    dismissedIds: existing?.autoCalc?.dismissedIds,
  };
  const base = existing ?? {
    id: `pe_auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    quoteRef: 'Auto-calculated', aliases: [], keywords: [],
  } as unknown as PriceEntry;
  return {
    ...base, description, size, unit, rate: opt.rate, supplierName: autoCalc.targetSupplier,
    quoteDate: autoCalc.createdAt.slice(0, 10), isEstimate: true, autoCalc,
    keywords: generateKeywords(description, size, base.aliases),
    priceHistory: existing && existing.rate !== opt.rate
      ? [...(existing.priceHistory || []), { rate: existing.rate, date: existing.quoteDate, supplierName: existing.supplierName }]
      : existing?.priceHistory,
  };
}

/** Real quoted entry that likely replaces an estimate (same supplier, similar description & size). */
export function findQuoteMatch(est: PriceEntry, db: PriceEntry[]): PriceEntry | null {
  const dismissed = new Set(est.autoCalc?.dismissedIds || []);
  const hits = db.filter(p => p.id !== est.id && !p.autoCalc && !p.isEstimate && p.rate > 0 && !dismissed.has(p.id)
    && norm(p.supplierName) === norm(est.supplierName)
    && sizesMatch(p.size || p.description, est.size)
    && descSimilarity(p.description, est.description) >= 0.5);
  return hits.sort((a, b) => (b.quoteDate || '').localeCompare(a.quoteDate || ''))[0] ?? null;
}

export function isStale(e: PriceEntry): boolean {
  if (!e.autoCalc) return false;
  return Date.now() - new Date(e.autoCalc.createdAt).getTime() > AUTO_STALE_DAYS * 86400000;
}

/** Suggested name for an estimate: swap the source size for the target size and fix pack text. */
export function suggestDescription(srcDesc: string, srcSize: string, targetSize: string, packType: 'piece' | 'carton', packQty: number): string {
  let d = srcDesc;
  const from = primarySize(srcSize) ?? primarySize(srcDesc);
  const to = primarySize(targetSize);
  if (from && to) d = d.replace(new RegExp(`\\b${String(from).replace('.', '\\.')}(\\s*mm)?\\b`, 'i'), m => `${to}${/mm/i.test(m) ? (m.match(/mm/i)![0]) : ''}`);
  const packRe = /\s*\d+\s*(?:pcs|pce|pc|pieces|nos)\s*(?:\/|per)?\s*(?:ctn|carton|box|pkt)?/i;
  if (packType === 'piece') d = d.replace(packRe, '');
  else d = packRe.test(d) ? d.replace(packRe, ` ${packQty}PCS/CTN`) : `${d} ${packQty}PCS/CTN`;
  return d.replace(/\s{2,}/g, ' ').trim();
}
