/**
 * Take-Off building blocks shared by every element kind (v6.1: moved out of kinds.ts so the
 * services, joinery and septic kinds can live in their own files).
 */
import { MIX_PRESETS, MixName, MixUse, TOElement, TOLine, TOSettings, TradeId, DimRow } from './model';

export type FieldType = 'num' | 'text' | 'sel' | 'bool' | 'ref';
export interface Field {
  k: string; l: string; t?: FieldType; u?: string; def: any; opts?: string[]; hint?: string;
  /** v6.1.2: hover-help sentence for this field (filled from tips.ts for every field). */
  tip?: string;
  /** v6.1 'ref' fields: pick another element of these kinds from a drop-down (stores its id). */
  ref?: string[];
  /** v6.1 row tables: the column sits in the row's "More options" fold instead of the table. */
  more?: boolean;
  /** v6.1: only shown when this returns true (gets the row, or the element inputs). */
  when?: (r: Record<string, any>) => boolean;
}
export interface RowsField { k: string; l: string; t: 'rows'; cols: Field[]; def: Record<string, any>[]; hint?: string; tip?: string; when?: (p: Record<string, any>) => boolean }
export type AnyField = Field | RowsField;

/** Shared measurements one element hands to another (painting reads walls, rooms and roofs). */
export interface Geo { intWallArea: number; extWallArea: number; ceilingArea: number; trimLm: number; doorArea: number; openingAreaInt: number }
export interface Ctx {
  s: TOSettings;
  c: Record<string, number>;
  elements: TOElement[];
  geo: Geo;
}
export interface Kind {
  id: string;
  trade: TradeId;
  label: string;
  blurb: string;
  fields: AnyField[];
  compute: (p: Record<string, any>, ctx: Ctx, el: TOElement) => TOLine[];
  /** Runs after every other kind (reads ctx.geo). */
  late?: boolean;
  /** v6.1: only one of these makes sense per take-off (a second Painting would count the paint twice). */
  single?: boolean;
  /** v6.1: bring inputs saved by an older version up to date (runs before missing defaults are filled). */
  upgrade?: (p: Record<string, any>, all: TOElement[]) => Record<string, any>;
}

/** v6.1: find the element a 'ref' field points at: by id, then by name (older saves typed names). */
export function findRef(all: TOElement[], v: any, kinds: string[]): TOElement | undefined {
  const s = String(v ?? '').trim();
  if (!s) return undefined;
  const pool = all.filter(e => kinds.includes(e.kind));
  return pool.find(e => e.id === s) || pool.find(e => e.name.trim().toLowerCase() === s.toLowerCase());
}

/* ---------------------------------------------------------------- helpers */
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const num = (v: any, d = 0) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : d; };
export const ceilN = (n: number) => Math.ceil(n - 1e-9);
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const mm = (m: number) => Math.round(m * 1000);
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function dim(t: number, d: number[], note?: string, ddt?: boolean): DimRow {
  const q = r3(t * d.reduce((a, b) => a * b, 1));
  return { t: r3(t), d: d.map(r3), q, note, ddt: ddt || undefined };
}
export function line(key: string, trade: TradeId, desc: string, unit: string, dims: DimRow[], o: Partial<TOLine> = {}): TOLine {
  const net = r3(dims.reduce((s, x) => s + (x.ddt ? -x.q : x.q), 0));
  return { key, trade, desc, unit, dims, net: Math.max(0, net), ...o };
}
export const timber = (key: string, trade: TradeId, desc: string, size: string, len: number, dims: DimRow[], whole = false) =>
  line(key, trade, desc, 'm', dims, { size: `${size} × ${len} m`, per: len, orderUnit: 'lengths', ...(whole ? { whole: true } : {}) });
export const each = (key: string, trade: TradeId, desc: string, n: number, note: string, size?: string, unit = 'no') =>
  line(key, trade, desc, unit, [dim(n, [1], note)], { size, noWaste: true });

export function mixOf(ctx: Ctx, use: MixUse, override?: string): MixName {
  if (override && override !== 'preset') return override as MixName;
  return ctx.s.mixOverride[use] || MIX_PRESETS[ctx.s.mixPreset][use];
}
export const MIX_FIELD = (use: MixUse): Field => ({ k: 'mix', l: 'Concrete mix', t: 'sel', def: 'preset', opts: ['preset', '1:1.5:3', '1:2:4', '1:3:6', '1:4:8', '1:10:12'], hint: `Preset follows Settings (${use})` });

/** Concrete volume → (site mix) cement bags, sand, aggregate | (delivered) ready-mix m³. */
export function concrete(ctx: Ctx, use: MixUse, vol: number, label: string, override?: string): TOLine[] {
  if (vol <= 0) return [];
  const mix = mixOf(ctx, use, override);
  const [c, s, a] = mix.split(':').map(Number);
  const sum = c + s + a, dry = ctx.c.dryVolume;
  const volLine = line(`conc.vol.${mix}`, 'concrete', `Concrete ${mix}`, 'm³', [dim(1, [vol], label)], { size: `mix ${mix}` });
  if (ctx.s.concreteSupply === 'delivered') return [{ ...volLine, desc: `Ready-mixed concrete ${mix}`, orderUnit: 'm³', per: 0.2, bulk: true }];
  return [
    { ...volLine, noWaste: true, info: true },
    line('conc.cement', 'concrete', 'Cement', 'kg', [dim(1, [vol, dry, c / sum, ctx.c.cementDensity], `${label} (${mix})`)], { size: `${ctx.c.bagKg} kg bag`, per: ctx.c.bagKg, orderUnit: 'bags' }),
    line('conc.sand', 'concrete', 'Sand', 'm³', [dim(1, [vol, dry, s / sum], `${label} (${mix})`)], { per: 0.5, bulk: true }),
    line('conc.agg', 'concrete', 'Aggregate (crushed stone)', 'm³', [dim(1, [vol, dry, a / sum], `${label} (${mix})`)], { per: 0.5, bulk: true }),
  ];
}
/** Excavation for footings: dig (with working space), backfill around the concrete, cart away spoil. */
export function excavation(ctx: Ctx, count: number, L: number, W: number, D: number, label: string, concVol: number): TOLine[] {
  const ws = ctx.c.workingSpace;
  const dig = dim(count, [L, W + 2 * ws, D], label);
  const back = Math.max(0, dig.q - concVol);
  return [
    line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', [dig]),
    line('exc.backfill', 'excav', 'Backfill and compact', 'm³', [dim(1, [r3(back)], `${label}: dug ${dig.q} − concrete ${r3(concVol)}`)]),
    line('exc.cartaway', 'excav', 'Cart away surplus spoil', 'm³', [dim(1, [concVol, ctx.c.bulking], `${label} (bulked)`)]),
  ];
}
/** Deformed bars and ligatures for a concrete member. */
export function rebar(ctx: Ctx, count: number, L: number, bars: number, dia: number, label: string, section?: { w: number; h: number; ligDia: number; ligSp: number }): TOLine[] {
  const out: TOLine[] = [];
  if (bars > 0 && dia > 0) out.push(line(`reo.n${dia}`, 'concrete', `Deformed bar N${dia}`, 'm', [dim(count * bars, [L + 0.3], `${label}: ${bars} bars + 0.3 m laps`)], { size: `${dia} mm × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }));
  if (section && section.ligSp > 0 && section.ligDia > 0) {
    const n = ceilN(L / section.ligSp) + 1;
    const len = 2 * (section.w + section.h) - 8 * 0.04 + 0.15;
    out.push(line(`reo.r${section.ligDia}`, 'concrete', `Ligature bar R${section.ligDia}`, 'm', [dim(count * n, [r3(len)], `${label}: ligs @ ${section.ligSp} m`)], { size: `${section.ligDia} mm × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }));
  }
  return out;
}
export function nails(ctx: Ctx, framingLm: number, label: string): TOLine {
  return line('frm.nails', 'carpentry', 'Framing nails (400 g pack)', 'm', [dim(1, [r3(framingLm)], `${label}: framing lm`)], { size: '75 mm bright', per: ctx.c.nailsLmPerPack, orderUnit: 'packs' });
}
export const lintelSize = (span: number) => span <= 0.9 ? '100x50' : span <= 1.5 ? '150x50' : span <= 2.4 ? '200x50' : '250x50 (engineer to confirm)';
export const sumRows = (rows: any[], f: (r: any) => number) => (rows || []).reduce((s, r) => s + f(r), 0);
