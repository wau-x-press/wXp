/**
 * v6.2: SketchUp → wXp. The wXp Building Library (SketchUp extension) exports a "wXp take-off file"
 * (.wxptakeoff.json, format "wxp-takeoff", schemaVersion 1). Every item is a NET quantity for one part
 * of the model (no prices, no waste, no stock rounding — the app adds those).
 *
 * All imported items live in ONE Take-Off element of kind 'sketchup' ("From SketchUp"). Items with the
 * same line id + size (+ material / profile / config) add up into one summary row keyed
 * `su.<line>.<size>[.<material>]`, so linked BOQ rows survive every re-export.
 *
 * Update from SketchUp only ever touches that element's rows that came from the file (they carry a key):
 *   - rows are matched by key, then (v6.4) by part + line so a size change updates the row instead of replacing it
 *   - new → row added; matched → quantity and text updated; gone from the model → row dropped
 *   - a row whose quantity you changed by hand keeps your quantity (you may take SketchUp's), and is kept and
 *     marked "Not in model" when it leaves the model
 *   - rows you added yourself (no key), every other element and every BOQ row are never removed.
 */
import { Kind, line, dim, num, r3, slug } from './lib';
import { LineDetail, TOElement, TOLine, TradeId, TRADES, TakeoffState } from './model';
import { elementForLine } from './elements';

export const SU_FORMAT = 'wxp-takeoff';
export const SU_SCHEMA = 1;
export const SU_KIND = 'sketchup';

export interface SuItem {
  key: string; line: string; partId: string; builder: string; trade: TradeId;
  desc: string; size: string; qty: number; unit: string; attrs: Record<string, any>;
  element?: string; elementLabel?: string;
}
export interface SuView { id: string; file: string }
export interface SuFile {
  exportedAt: string; libraryVersion: string; projectName: string; model: string; items: SuItem[]; checks: string[];
  views: SuView[]; cad: SuView[]; levels?: { ngl?: number; floor?: number };
}
/** One row of the "From SketchUp" element (plain JSON, saved with the project). */
export interface SuRow {
  key: string; line: string; desc: string; size: string; trade: TradeId; unit: string;
  qty: number; fileQty: number; part: string; room: string; material: string; info?: boolean;
  /** Whole-piece members (studs, stumps, rafters…): pieces of one length, each cut from its own stock length. */
  pieces?: number; lenMm?: number;
  /** v6.4: "By element" group, and the ceiling facts from the model. */
  element?: string; thickness?: string; sheets?: number; grid?: string;
  /** v6.4: you changed this row's quantity and it is no longer in the model. Kept until you delete it. */
  missing?: boolean;
}

const TRADE_IDS = new Set<string>(TRADES.map(t => t.id));
const UNIT_IN: Record<string, string> = { m: 'm', lm: 'm', m2: 'm2', 'm²': 'm2', sqm: 'm2', m3: 'm3', 'm³': 'm3', no: 'no', nr: 'no', ea: 'no', each: 'no', kg: 'kg' };
const INFO_LINES = /(^|\.)area$|^floor\.ngl$/;

export class SuFileError extends Error {}

/** Read and check a take-off file. Throws SuFileError with a plain message when it can't be used. */
export function parseSuFile(text: string): SuFile {
  let d: any;
  try { d = JSON.parse(text); } catch { throw new SuFileError('This file is not a wXp take-off file (it could not be read as JSON).'); }
  if (!d || typeof d !== 'object' || d.format !== SU_FORMAT) throw new SuFileError('This is not a wXp take-off file. In SketchUp use the wXp panel ▸ Take-off ▸ Export to wXp.');
  const v = typeof d.schemaVersion === 'number' ? d.schemaVersion : 1;
  if (v > SU_SCHEMA) throw new SuFileError(`This take-off file was made by a newer wXp extension (file version ${v}; this app reads up to ${SU_SCHEMA}). Update the wXp app first.`);
  if (!Array.isArray(d.items)) throw new SuFileError('This take-off file has no items list.');
  const items: SuItem[] = [];
  const seen = new Set<string>();
  for (const raw of d.items) {
    if (!raw || typeof raw !== 'object') continue;
    const key = String(raw.key ?? '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const lineId = String(raw.group ?? raw.line ?? (key.split(':')[1] || key)).trim();
    const trade = (TRADE_IDS.has(raw.trade) ? raw.trade : 'carpentry') as TradeId;
    const unit = UNIT_IN[String(raw.unit ?? 'no').trim().toLowerCase()] ?? String(raw.unit ?? 'no');
    const qty = num(raw.qty);
    items.push({
      key, line: lineId, partId: String(raw.partId ?? ''), builder: String(raw.builder ?? ''), trade,
      desc: String(raw.description ?? raw.desc ?? lineId).trim() || lineId, size: String(raw.size ?? '').trim(),
      qty: qty > 0 ? qty : 0, unit, attrs: raw.attrs && typeof raw.attrs === 'object' ? raw.attrs : {},
      element: String(raw.element ?? ''), elementLabel: String(raw.elementLabel ?? ''),
    });
  }
  return {
    exportedAt: String(d.exportedAt ?? ''), libraryVersion: String(d.libraryVersion ?? ''), projectName: String(d.projectName ?? ''), model: String(d.model ?? ''),
    items, views: viewsOf(d.views), cad: viewsOf(d.cad),
    levels: d.levels && typeof d.levels === 'object' ? { ngl: num(d.levels.ngl), floor: num(d.levels.floor) } : undefined, checks: Array.isArray(d.checks) ? d.checks.map((c: any) => String(typeof c === 'object' && c ? c.text ?? c.message ?? JSON.stringify(c) : c)) : [],
  };
}

const viewsOf = (v: any): SuView[] => (Array.isArray(v) ? v : []).filter(x => x && typeof x.file === 'string').map(x => ({ id: String(x.id ?? x.file), file: String(x.file) }));

export const rowFromItem = (it: SuItem): SuRow => ({
  key: it.key, line: it.line, desc: it.desc, size: it.size, trade: it.trade, unit: it.unit, qty: r3(it.qty), fileQty: r3(it.qty),
  part: it.builder || it.partId, room: String(it.attrs.room ?? ''), material: String(it.attrs.material ?? it.attrs.profile ?? it.attrs.config ?? ''),
  element: it.elementLabel || elementForLine(it.line),
  ...(it.attrs.thickness ? { thickness: String(it.attrs.thickness) } : {}),
  ...(num(it.attrs.sheets) > 0 ? { sheets: Math.round(num(it.attrs.sheets)) } : {}),
  ...(it.attrs.grid ? { grid: String(it.attrs.grid) } : {}),
  ...(it.attrs.info === true || INFO_LINES.test(it.line) ? { info: true } : {}),
  ...(num(it.attrs.pieces) > 0 && num(it.attrs.lengthMm) > 0 ? { pieces: Math.round(num(it.attrs.pieces)), lenMm: Math.round(num(it.attrs.lengthMm)) } : {}),
});

const handChanged = (r: SuRow) => r.key && Math.abs(num(r.qty) - num(r.fileQty)) > 1e-6;

export interface SuDiff {
  added: SuRow[];
  changed: { row: SuRow; from: number; to: number; sizeFrom?: string }[];
  /** Rows you changed by hand whose model figure or size moved: your quantity stays unless you take the new one. */
  kept: { row: SuRow; yours: number; sketchup: number; was: number; sizeFrom?: string }[];
  /** Changed by hand and no longer in the model: kept, marked "Not in model". */
  missing: SuRow[];
  /** Untouched rows no longer in the model: removed. */
  gone: SuRow[];
  /** Rows that now summarise under a different key (usually a size change), so their BOQ row changes. */
  moved: { from: SuRow; to: SuRow }[];
  same: number;
  rows: SuRow[];
}

/** Stable identity: the SketchUp part and what it is, never the size. Keys are "<partId>:<line>:<size>". */
const identity = (key: string, line: string) => `${key.split(':')[0]}|${line}`;

/**
 * Pair each old row with its new one. Same key first; then rows whose size changed, by part + line, then by
 * room and material. Only an unmistakable one-to-one pair is matched: otherwise nothing is guessed.
 */
function pairRows(old: SuRow[], next: SuRow[]): Map<SuRow, SuRow> {
  const pairs = new Map<SuRow, SuRow>(); // new → old
  const left = new Set(old);
  const byKey = new Map(old.map(r => [r.key, r]));
  for (const n of next) { const o = byKey.get(n.key); if (o && left.has(o)) { pairs.set(n, o); left.delete(o); } }
  for (const narrow of [(r: SuRow) => identity(r.key, r.line), (r: SuRow) => `${identity(r.key, r.line)}|${r.room}|${r.material}`]) {
    const group = (rows: Iterable<SuRow>) => {
      const m = new Map<string, SuRow[]>();
      for (const r of rows) m.set(narrow(r), [...(m.get(narrow(r)) || []), r]);
      return m;
    };
    const olds = group(left);
    for (const [id, ns] of group(next.filter(n => !pairs.has(n)))) {
      const os = olds.get(id);
      if (ns.length === 1 && os?.length === 1) { pairs.set(ns[0], os[0]); left.delete(os[0]); }
    }
  }
  return pairs;
}

/** Work out what an update would do, and the element's rows afterwards. Never drops a hand-added or hand-changed row. */
export function diffImport(old: SuRow[], file: SuFile): SuDiff {
  // A row copied in the app carries its original's key: the copy counts as added by hand.
  const seen = new Set<string>();
  const keyed: SuRow[] = [], own: SuRow[] = [];
  for (const r of old) {
    if (r.key && !seen.has(r.key)) { seen.add(r.key); keyed.push(r); }
    else own.push(r.key ? { ...r, key: '', fileQty: 0, missing: undefined } : r);
  }
  const next = file.items.map(rowFromItem);
  const pairs = pairRows(keyed, next);
  const out: SuDiff = { added: [], changed: [], kept: [], missing: [], gone: [], moved: [], same: 0, rows: [] };
  for (const n of next) {
    const prev = pairs.get(n);
    if (!prev) { out.added.push(n); out.rows.push(n); continue; }
    if (suKey(prev) !== suKey(n)) out.moved.push({ from: prev, to: n });
    const sizeFrom = prev.size !== n.size ? prev.size : undefined;
    const textMoved = !!sizeFrom || prev.desc !== n.desc || prev.material !== n.material;
    if (handChanged(prev)) {
      const row = { ...n, qty: prev.qty };
      if (textMoved || Math.abs(prev.fileQty - n.fileQty) > 1e-6) out.kept.push({ row, yours: prev.qty, sketchup: n.fileQty, was: prev.fileQty, sizeFrom });
      else out.same++;
      out.rows.push(row);
      continue;
    }
    if (textMoved || Math.abs(prev.qty - n.qty) > 1e-6) out.changed.push({ row: n, from: prev.qty, to: n.qty, sizeFrom });
    else out.same++;
    out.rows.push(n);
  }
  const used = new Set(pairs.values());
  for (const r of keyed) {
    if (used.has(r)) continue;
    if (handChanged(r)) { const row = { ...r, missing: true }; out.missing.push(row); out.rows.push(row); }
    else out.gone.push(r);
  }
  out.rows.push(...own); // added by hand: always kept
  return out;
}

/** The rows to save, taking SketchUp's figure for the hand-changed rows you chose to accept. */
export const acceptModel = (diff: SuDiff, keys: Set<string>): SuRow[] =>
  diff.rows.map(r => (r.key && keys.has(r.key) && !r.missing ? { ...r, qty: r.fileQty } : r));

/** A reason to stop and ask when the file looks like it comes from another model, or '' when it does not. */
export function otherModel(t: TakeoffState, file: SuFile): string {
  const old = ((suElement(t)?.params.rows || []) as SuRow[]).filter(r => r.key);
  if (!old.length) return '';
  const before = t.sketchup?.model;
  if (before && file.model && before !== file.model) return `This file is from the model "${file.model}". Your take-off was built from "${before}".`;
  const parts = new Set(file.items.map(i => i.key.split(':')[0]));
  return old.some(r => parts.has(r.key.split(':')[0])) ? '' : 'None of the parts in this file match your take-off. It looks like a different model (or the model was started again).';
}

/** Summary key for an imported row: same line + size (+ material) = one BOQ row. Keep stable. */
export function suKey(r: Pick<SuRow, 'line' | 'size' | 'material' | 'desc' | 'key'>): string {
  const base = r.line || slug(r.desc);
  const parts = ['su', ...base.split('.').map(slug)];
  if (r.size) parts.push(slug(r.size));
  if (r.material) parts.push(slug(r.material));
  return parts.filter(Boolean).join('.');
}

/** Pieces that come in stock lengths, and which ones are long (6 m) stock. */
const LONG = /bearer|joist|rafter|purlin|fascia|barge|stringer|beam|ridge_board|truss_chord/;
const TIMBERISH = /^\d+(\.\d+)?\s*x\s*\d+/i;
const SHEETS = /(\.|^)(lining|soffit|flooring)$/;

/** Turn one imported row into a dimension-paper line, applying the app's stock rules. */
export function suLine(r: SuRow, c: Record<string, number>, elName: string): TOLine | null {
  const q = num(r.qty);
  if (!(q > 0)) return null;
  const note = [r.part, r.room, r.missing ? 'Not in model' : ''].filter(Boolean).join(' · ') || elName;
  const sheets = r.thickness && r.unit === 'm2' ? (handChanged(r) ? Math.ceil(q / c.sheetM2 - 1e-9) : num(r.sheets)) : 0;
  const detail: LineDetail = {
    ...(r.thickness ? { thickness: r.thickness } : {}), ...(sheets > 0 ? { sheets } : {}),
    ...(r.grid ? { grid: r.grid } : {}), ...(r.missing ? { missing: true } : {}),
  };
  const out = suMeasure(r, c, note);
  return { ...out, element: r.element || elementForLine(r.line), ...(Object.keys(detail).length ? { detail } : {}) };
}

function suMeasure(r: SuRow, c: Record<string, number>, note: string): TOLine {
  const q = num(r.qty), key = suKey(r);
  const trade = (TRADE_IDS.has(r.trade) ? r.trade : 'carpentry') as TradeId;
  const desc = r.material && !r.desc.toLowerCase().includes(r.material.toLowerCase()) ? `${r.desc} (${r.material})` : r.desc;
  const sizeTxt = r.size.replace(/^(\d+(?:\.\d+)?)\s*x\s*(\d+)/i, '$1x$2');
  if (r.info) return line(key, trade, desc, unitOut(r.unit), [dim(1, [q], note)], { size: r.size || undefined, info: true, noWaste: true });
  if (r.unit === 'no' || r.unit === 'kg') return line(key, trade, desc, r.unit, [dim(q, [1], note)], { size: r.size || undefined, noWaste: r.unit === 'no' && trade === 'joinery' });
  if (r.unit === 'm' && (TIMBERISH.test(sizeTxt.replace(/^\d+\//, '')) || /stud|plate|nogg|batten|jamb|trimmer|cripple|lintel/.test(r.line))) {
    const L = num(r.lenMm) / 1000, n = num(r.pieces);
    const per = LONG.test(r.line) || L > c.timberLen + 1e-9 ? c.longLen : c.timberLen;
    // Whole pieces only when the pieces really make up this quantity (and the qty was not changed by hand)
    const whole = n > 0 && L > 0 && L <= per + 1e-9 && Math.abs(n * L - q) <= Math.max(0.05 * q, 0.01);
    return line(key, trade, desc, 'm', [whole ? dim(n, [r3(L)], note) : dim(1, [q], note)], { size: `${sizeTxt || '-'} × ${per} m`, per, orderUnit: 'lengths', ...(whole ? { whole: true } : {}) });
  }
  if (r.unit === 'm2') {
    if (/sisal/.test(r.line)) return line(key, trade, desc, 'm²', [dim(1, [q], note)], { size: r.size || undefined, per: c.sisalationRollM2, orderUnit: 'rolls' });
    if (/wire|mesh/.test(r.line)) return line(key, trade, desc, 'm²', [dim(1, [q], note)], { size: r.size || undefined, per: c.chickenWireRollM2, orderUnit: 'rolls' });
    if (SHEETS.test(r.line) && !/board|deck/i.test(r.material)) return line(key, trade, desc, 'm²', [dim(1, [q], note)], { size: r.size || '2400 × 1200 sheet', per: c.sheetM2, orderUnit: 'sheets' });
  }
  return line(key, trade, desc, unitOut(r.unit), [dim(1, [q], note)], { size: r.size || undefined });
}
const unitOut = (u: string) => (u === 'm2' ? 'm²' : u === 'm3' ? 'm³' : u);

const TRADE_OPTS = TRADES.map(t => t.id);
export const sketchupKind: Kind = {
  id: SU_KIND, trade: 'carpentry', label: 'From SketchUp', single: true,
  blurb: 'Everything measured in your SketchUp model (wXp Building Library ▸ Take-off ▸ Export to wXp). Use Update from SketchUp to bring changes in; rows you add yourself are never removed.',
  fields: [
    { k: 'rows', l: 'Items from the model', t: 'rows', hint: 'Grey rows are information only. Change a quantity and your figure is kept on the next update. Add your own rows at the bottom: they are never removed.', cols: [
      { k: 'desc', l: 'Description', t: 'text', def: '' },
      { k: 'size', l: 'Size', t: 'text', def: '' },
      { k: 'qty', l: 'Quantity', def: 0 },
      { k: 'unit', l: 'Unit', t: 'sel', def: 'no', opts: ['m', 'm2', 'm3', 'no', 'kg'] },
      { k: 'trade', l: 'Trade', t: 'sel', def: 'carpentry', opts: TRADE_OPTS, more: true },
      { k: 'material', l: 'Material / finish', t: 'text', def: '', more: true },
      { k: 'room', l: 'Room', t: 'text', def: '', more: true },
      { k: 'part', l: 'SketchUp part', t: 'text', def: '', more: true },
      { k: 'line', l: 'Line id', t: 'text', def: '', more: true },
      { k: 'fileQty', l: 'SketchUp quantity', def: 0, more: true },
      { k: 'element', l: 'Element', t: 'text', def: '', more: true },
      { k: 'thickness', l: 'Ceiling thickness (mm)', t: 'text', def: '', more: true, when: r => String(r.line).startsWith('ceiling.lining') },
      { k: 'sheets', l: 'Sheets in model', def: 0, more: true, when: r => String(r.line).startsWith('ceiling.lining') },
      { k: 'grid', l: 'Batten grid', t: 'text', def: '', more: true, when: r => String(r.line).startsWith('ceiling.battens') },
    ], def: [] },
    { k: 'source', l: 'Imported file', t: 'text', def: '', hint: 'Name and date of the last take-off file (set by Update from SketchUp)' },
  ],
  compute: (p, ctx, el) => (p.rows || []).map((r: any) => suLine({
    key: String(r.key ?? ''), line: String(r.line ?? ''), desc: String(r.desc ?? '').trim() || 'Item', size: String(r.size ?? ''),
    trade: r.trade, unit: UNIT_IN[String(r.unit ?? 'no').toLowerCase()] ?? String(r.unit ?? 'no'), qty: num(r.qty), fileQty: num(r.fileQty),
    part: String(r.part ?? ''), room: String(r.room ?? ''), material: String(r.material ?? ''), info: !!r.info, pieces: num(r.pieces), lenMm: num(r.lenMm),
    element: String(r.element ?? ''), thickness: String(r.thickness ?? ''), sheets: num(r.sheets), grid: String(r.grid ?? ''), missing: !!r.missing,
  }, ctx.c, el.name)).filter(Boolean) as TOLine[],
};

/** The take-off's SketchUp element, if it has one. */
export const suElement = (t: TakeoffState): TOElement | undefined => t.elements.find(e => e.kind === SU_KIND);

/** Apply an update: replace (or create) the SketchUp element's rows. Every other element is untouched. */
export function applyImport(t: TakeoffState, diff: SuDiff, fileName: string, file: SuFile, lastModified?: number, accept: Set<string> = new Set()): TakeoffState {
  const rows = acceptModel(diff, accept);
  const source = `${fileName}${file.exportedAt ? ` · exported ${file.exportedAt.slice(0, 16).replace('T', ' ')}` : ''}${file.libraryVersion ? ` · library ${file.libraryVersion}` : ''}`;
  const el = suElement(t);
  const next: TOElement = el
    ? { ...el, params: { ...el.params, rows, source } }
    : { id: `te_su_${Date.now().toString(36)}`, kind: SU_KIND, name: 'From SketchUp', on: true, params: { rows, source } };
  return {
    ...t,
    elements: el ? t.elements.map(e => (e.id === el.id ? next : e)) : [next, ...t.elements],
    sketchup: { fileName, exportedAt: file.exportedAt, importedAt: new Date().toISOString(), lastModified, checks: file.checks, views: file.views, cad: file.cad, levels: file.levels, model: file.model || t.sketchup?.model },
  };
}
