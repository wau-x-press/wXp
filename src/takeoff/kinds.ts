/**
 * Take-Off element kinds: the inputs each kind asks for and the rules that turn them into
 * dimension-paper lines. Rules follow the owner's own v26f take-off sheet (times × dimension = quantity,
 * minus deductions, ÷ stock length, rounded up) and fill the gaps his sheet left open.
 */
import { MIX_PRESETS, MixName, MixUse, TOElement, TOLine, TOSettings, TradeId, DimRow } from './model';

export type FieldType = 'num' | 'text' | 'sel' | 'bool';
export interface Field { k: string; l: string; t?: FieldType; u?: string; def: any; opts?: string[]; hint?: string }
export interface RowsField { k: string; l: string; t: 'rows'; cols: Field[]; def: Record<string, any>[] }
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
}

/* ---------------------------------------------------------------- helpers */
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
const num = (v: any, d = 0) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : d; };
const ceilN = (n: number) => Math.ceil(n - 1e-9);
const rad = (deg: number) => (deg * Math.PI) / 180;
const mm = (m: number) => Math.round(m * 1000);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function dim(t: number, d: number[], note?: string, ddt?: boolean): DimRow {
  const q = r3(t * d.reduce((a, b) => a * b, 1));
  return { t: r3(t), d: d.map(r3), q, note, ddt: ddt || undefined };
}
function line(key: string, trade: TradeId, desc: string, unit: string, dims: DimRow[], o: Partial<TOLine> = {}): TOLine {
  const net = r3(dims.reduce((s, x) => s + (x.ddt ? -x.q : x.q), 0));
  return { key, trade, desc, unit, dims, net: Math.max(0, net), ...o };
}
const timber = (key: string, trade: TradeId, desc: string, size: string, len: number, dims: DimRow[], whole = false) =>
  line(key, trade, desc, 'm', dims, { size: `${size} × ${len} m`, per: len, orderUnit: 'lengths', ...(whole ? { whole: true } : {}) });
const each = (key: string, trade: TradeId, desc: string, n: number, note: string, size?: string, unit = 'no') =>
  line(key, trade, desc, unit, [dim(n, [1], note)], { size, noWaste: true });

export function mixOf(ctx: Ctx, use: MixUse, override?: string): MixName {
  if (override && override !== 'preset') return override as MixName;
  return ctx.s.mixOverride[use] || MIX_PRESETS[ctx.s.mixPreset][use];
}
const MIX_FIELD = (use: MixUse): Field => ({ k: 'mix', l: 'Concrete mix', t: 'sel', def: 'preset', opts: ['preset', '1:1.5:3', '1:2:4', '1:3:6', '1:4:8', '1:10:12'], hint: `Preset follows Settings (${use})` });

/** Concrete volume → (site mix) cement bags, sand, aggregate | (delivered) ready-mix m³. */
function concrete(ctx: Ctx, use: MixUse, vol: number, label: string, override?: string): TOLine[] {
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
function excavation(ctx: Ctx, count: number, L: number, W: number, D: number, label: string, concVol: number): TOLine[] {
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
function rebar(ctx: Ctx, count: number, L: number, bars: number, dia: number, label: string, section?: { w: number; h: number; ligDia: number; ligSp: number }): TOLine[] {
  const out: TOLine[] = [];
  if (bars > 0 && dia > 0) out.push(line(`reo.n${dia}`, 'concrete', `Deformed bar N${dia}`, 'm', [dim(count * bars, [L + 0.3], `${label}: ${bars} bars + 0.3 m laps`)], { size: `${dia} mm × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }));
  if (section && section.ligSp > 0 && section.ligDia > 0) {
    const n = ceilN(L / section.ligSp) + 1;
    const len = 2 * (section.w + section.h) - 8 * 0.04 + 0.15;
    out.push(line(`reo.r${section.ligDia}`, 'concrete', `Ligature bar R${section.ligDia}`, 'm', [dim(count * n, [r3(len)], `${label}: ligs @ ${section.ligSp} m`)], { size: `${section.ligDia} mm × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }));
  }
  return out;
}
function nails(ctx: Ctx, framingLm: number, label: string): TOLine {
  return line('frm.nails', 'carpentry', 'Framing nails (400 g pack)', 'm', [dim(1, [r3(framingLm)], `${label}: framing lm`)], { size: '75 mm bright', per: ctx.c.nailsLmPerPack, orderUnit: 'packs' });
}
const lintelSize = (span: number) => span <= 0.9 ? '100x50' : span <= 1.5 ? '150x50' : span <= 2.4 ? '200x50' : '250x50 (engineer to confirm)';
const sumRows = (rows: any[], f: (r: any) => number) => (rows || []).reduce((s, r) => s + f(r), 0);

/* --------------------------------------------------------------- the kinds */
const PRELIM_ROWS = [
  { item: 'Site establishment & set-up', unit: 'item', qty: 1 },
  { item: 'Temporary toilet', unit: 'week', qty: 0 },
  { item: 'Scaffold hire', unit: 'week', qty: 0 },
  { item: 'Freight of materials to site', unit: 'trip', qty: 1 },
  { item: 'Site security', unit: 'week', qty: 0 },
  { item: 'Temporary water & power', unit: 'item', qty: 1 },
];
const CLEANUP_ROWS = [
  { item: 'Builders clean (inside & out)', unit: 'item', qty: 1 },
  { item: 'Rubbish removal', unit: 'load', qty: 2 },
  { item: 'Final inspection, defects & handover documents', unit: 'item', qty: 1 },
];
const listRows = (prefix: string, trade: TradeId) => (p: Record<string, any>) =>
  (p.rows || []).filter((r: any) => num(r.qty) > 0 && r.item).map((r: any) =>
    line(`${prefix}.${slug(r.item)}`, trade, r.item, r.unit || 'item', [dim(num(r.qty), [1], r.item)], { noWaste: true }));

export const KINDS: Kind[] = [
  /* ----------------------------------------------------------- preliminaries */
  {
    id: 'prelims', trade: 'prelims', label: 'Preliminaries', blurb: 'Site set-up, hire, freight and security',
    fields: [{ k: 'rows', l: 'Items', t: 'rows', cols: [{ k: 'item', l: 'Item', t: 'text', def: '' }, { k: 'unit', l: 'Unit', t: 'text', def: 'item' }, { k: 'qty', l: 'Qty', def: 1 }], def: PRELIM_ROWS }],
    compute: listRows('pre', 'prelims'),
  },
  /* ---------------------------------------------------------------- site works */
  {
    id: 'site', trade: 'site', label: 'Site clearing & set-out', blurb: 'Clear the site, strip topsoil, profiles and string lines',
    fields: [
      { k: 'L', l: 'Building length', u: 'm', def: 10 }, { k: 'W', l: 'Building width', u: 'm', def: 6 },
      { k: 'margin', l: 'Clear beyond building', u: 'm', def: 2 }, { k: 'topsoil', l: 'Topsoil strip depth', u: 'm', def: 0.1 },
      { k: 'profileSize', l: 'Profile timber', t: 'text', def: '75x38' },
    ],
    compute: (p, ctx) => {
      const L = num(p.L), W = num(p.W), m = num(p.margin), d = num(p.topsoil);
      const out = [line('site.clear', 'site', 'Clear site of vegetation', 'm²', [dim(1, [L + 2 * m, W + 2 * m], 'building + margin')])];
      if (d > 0) out.push(line('site.topsoil', 'site', 'Strip topsoil and stockpile', 'm³', [dim(1, [L + 2 * m, W + 2 * m, d], 'building + margin')]));
      out.push(each('site.setout', 'site', 'Set out building (profiles, string lines, levels)', 1, 'set out', undefined, 'item'));
      out.push(timber('site.profiles', 'site', 'Profile boards & pegs', p.profileSize || '75x38', ctx.c.timberLen, [dim(2, [L + W], 'perimeter'), dim(4, [2.4], 'corner profiles')]));
      return out;
    },
  },
  /* -------------------------------------------------------------- excavation */
  {
    id: 'excavation', trade: 'excav', label: 'Excavation (general)', blurb: 'Any extra digging: trenches, pits, bulk cut and fill',
    fields: [
      { k: 'rows', l: 'Excavations', t: 'rows', cols: [{ k: 'desc', l: 'What', t: 'text', def: 'Trench' }, { k: 'n', l: 'No.', def: 1 }, { k: 'L', l: 'L (m)', def: 1 }, { k: 'W', l: 'W (m)', def: 0.6 }, { k: 'D', l: 'D (m)', def: 0.6 }], def: [] },
      { k: 'cartAway', l: 'Cart away all spoil', t: 'bool', def: false },
      { k: 'fill', l: 'Imported fill (m³)', u: 'm³', def: 0 },
    ],
    compute: (p, ctx) => {
      const dims = (p.rows || []).map((r: any) => dim(num(r.n, 1), [num(r.L), num(r.W), num(r.D)], r.desc));
      const out: TOLine[] = [];
      if (dims.length) out.push(line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', dims));
      if (dims.length && p.cartAway) out.push(line('exc.cartaway', 'excav', 'Cart away surplus spoil', 'm³', dims.map((d: DimRow) => dim(1, [d.q, ctx.c.bulking], `${d.note} (bulked)`))));
      if (num(p.fill) > 0) out.push(line('site.fill', 'excav', 'Imported fill, placed and compacted', 'm³', [dim(1, [num(p.fill)], 'fill')], { per: 0.5, bulk: true }));
      return out;
    },
  },
  /* ---------------------------------------------------------------- concrete */
  {
    id: 'slab', trade: 'concrete', label: 'Concrete floor slab', blurb: 'Slab on ground with fill, membrane, mesh and termite barrier',
    fields: [
      { k: 'L', l: 'Length', u: 'm', def: 10 }, { k: 'W', l: 'Width', u: 'm', def: 6 }, { k: 'thick', l: 'Thickness', u: 'm', def: 0.1 },
      { k: 'fill', l: 'Hardcore fill depth', u: 'm', def: 0.1 }, { k: 'sand', l: 'Sand bed depth', u: 'm', def: 0.05 },
      { k: 'membrane', l: 'Plastic membrane', t: 'bool', def: true }, { k: 'mesh', l: 'Mesh (F62)', t: 'bool', def: true },
      { k: 'chairs', l: 'Bar chairs', t: 'bool', def: true }, { k: 'termite', l: 'Termite treatment', t: 'bool', def: true },
      MIX_FIELD('slab'),
    ],
    compute: (p, ctx) => {
      const L = num(p.L), W = num(p.W), A = L * W, t = num(p.thick);
      const out: TOLine[] = [];
      if (num(p.fill) > 0) out.push(line('site.fill', 'excav', 'Hardcore fill, placed and compacted', 'm³', [dim(1, [L, W, num(p.fill)], 'under slab')], { per: 0.5, bulk: true }));
      if (num(p.sand) > 0) out.push(line('conc.sandbed', 'concrete', 'Sand bed under slab', 'm³', [dim(1, [L, W, num(p.sand)], 'under slab')], { per: 0.5, bulk: true }));
      if (p.membrane) out.push(line('conc.membrane', 'concrete', 'Plastic membrane (Visqueen)', 'm²', [dim(1, [L + 0.6, W + 0.6], 'slab + 300 mm turn-ups')], { size: '0.2 mm, 2 m × 100 m roll', per: ctx.c.membraneRollM2, orderUnit: 'rolls' }));
      if (p.termite) out.push(line('conc.termite', 'concrete', 'Termite treatment to ground', 'm²', [dim(1, [L, W], 'slab area')], { noWaste: true, per: 1, orderUnit: 'm²' }));
      if (p.mesh) out.push(line('reo.mesh', 'concrete', 'Reinforcing mesh F62', 'm²', [dim(1, [L, W], 'slab area')], { size: 'sheet', per: ctx.c.meshSheetM2, orderUnit: 'sheets' }));
      if (p.chairs) out.push(line('reo.chairs', 'concrete', 'Bar chairs', 'no', [dim(1, [r3(A / ctx.c.chairM2)], `${r3(A)} m² ÷ ${ctx.c.chairM2}`)], { size: 'bag of 100', per: ctx.c.chairsPerBag, orderUnit: 'bags' }));
      out.push(line('form.edge', 'concrete', 'Edge formwork to slab', 'm²', [dim(2, [L + W, Math.max(t, 0.1)], 'slab edges')], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }));
      out.push(...concrete(ctx, 'slab', L * W * t, `Slab ${L} × ${W} × ${t}`, p.mix));
      return out;
    },
  },
  {
    id: 'edgeBeam', trade: 'concrete', label: 'Edge beam / strip footing', blurb: 'Continuous footings and slab edge beams with bars',
    fields: [
      { k: 'L', l: 'Total length', u: 'm', def: 32 }, { k: 'W', l: 'Width', u: 'm', def: 0.3 }, { k: 'D', l: 'Depth', u: 'm', def: 0.4 },
      { k: 'bars', l: 'Main bars', def: 4 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 }, { k: 'ligDia', l: 'Ligature size', u: 'mm', def: 6 }, { k: 'ligSp', l: 'Ligature spacing', u: 'm', def: 0.3 },
      { k: 'excavate', l: 'Excavate for it', t: 'bool', def: true }, { k: 'formwork', l: 'Formwork both sides', t: 'bool', def: false },
      MIX_FIELD('footing'),
    ],
    compute: (p, ctx, el) => {
      const L = num(p.L), W = num(p.W), D = num(p.D), vol = L * W * D;
      const out: TOLine[] = [];
      if (p.excavate) out.push(...excavation(ctx, 1, L, W, D, el.name, vol));
      if (p.formwork) out.push(line('form.sides', 'concrete', 'Formwork to sides of footings', 'm²', [dim(2, [L, D], el.name)], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }));
      out.push(...rebar(ctx, 1, L, num(p.bars), num(p.dia), el.name, { w: W, h: D, ligDia: num(p.ligDia), ligSp: num(p.ligSp) }));
      out.push(...concrete(ctx, 'footing', vol, `${el.name} ${L} × ${W} × ${D}`, p.mix));
      return out;
    },
  },
  {
    id: 'padFootings', trade: 'concrete', label: 'Pad footings', blurb: 'Isolated pads for columns or posts',
    fields: [
      { k: 'n', l: 'Number of pads', def: 6 }, { k: 'L', l: 'Length', u: 'm', def: 0.6 }, { k: 'W', l: 'Width', u: 'm', def: 0.6 }, { k: 'D', l: 'Depth', u: 'm', def: 0.4 },
      { k: 'bars', l: 'Bars each way', def: 0 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 }, { k: 'excavate', l: 'Excavate for them', t: 'bool', def: true },
      MIX_FIELD('pad'),
    ],
    compute: (p, ctx, el) => {
      const n = num(p.n), L = num(p.L), W = num(p.W), D = num(p.D), vol = n * L * W * D;
      const out: TOLine[] = [];
      if (p.excavate) out.push(...excavation(ctx, n, L, W, D, el.name, vol));
      if (num(p.bars) > 0) out.push(...rebar(ctx, n * 2, Math.max(L, W), num(p.bars), num(p.dia), el.name));
      out.push(...concrete(ctx, 'pad', vol, `${n} pads ${L} × ${W} × ${D}`, p.mix));
      return out;
    },
  },
  {
    id: 'member', trade: 'concrete', label: 'Columns, beams & lintels (concrete)', blurb: 'Any cast-in-place concrete member with bars',
    fields: [
      { k: 'n', l: 'How many', def: 4 }, { k: 'L', l: 'Length / height', u: 'm', def: 3 }, { k: 'W', l: 'Width', u: 'm', def: 0.2 }, { k: 'H', l: 'Depth', u: 'm', def: 0.2 },
      { k: 'bars', l: 'Main bars', def: 4 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 }, { k: 'ligDia', l: 'Ligature size', u: 'mm', def: 6 }, { k: 'ligSp', l: 'Ligature spacing', u: 'm', def: 0.2 },
      { k: 'faces', l: 'Formwork faces', def: 4, hint: '4 for columns, 3 for beams' },
      MIX_FIELD('member'),
    ],
    compute: (p, ctx, el) => {
      const n = num(p.n), L = num(p.L), W = num(p.W), H = num(p.H), faces = num(p.faces, 4);
      const fw = faces >= 4 ? 2 * (W + H) : W + 2 * H;
      return [
        line('form.members', 'concrete', 'Formwork to columns & beams', 'm²', [dim(n, [L, r3(fw)], el.name)], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }),
        ...rebar(ctx, n, L, num(p.bars), num(p.dia), el.name, { w: W, h: H, ligDia: num(p.ligDia), ligSp: num(p.ligSp) }),
        ...concrete(ctx, 'member', n * L * W * H, `${el.name} ${n} × ${L} × ${W} × ${H}`, p.mix),
      ];
    },
  },
  /* ------------------------------------------------------- stumps and posts */
  {
    id: 'stumps', trade: 'steel', label: 'Stumps / posts on pads', blurb: 'Timber or steel stumps for raised floors, with concrete pads and bolts',
    fields: [
      { k: 'n', l: 'Number of stumps', def: 0, hint: '0 = work out from the floor grid below' },
      { k: 'L', l: 'Floor length', u: 'm', def: 10 }, { k: 'W', l: 'Floor width', u: 'm', def: 6 },
      { k: 'rowSp', l: 'Bearer row spacing', u: 'm', def: 1.8 }, { k: 'sp', l: 'Stump spacing along rows', u: 'm', def: 1.8 },
      { k: 'H', l: 'Stump length', u: 'm', def: 2 }, { k: 'size', l: 'Stump size', t: 'text', def: 'HWD 125x125' }, { k: 'len', l: 'Stock length', u: 'm', def: 2 },
      { k: 'padL', l: 'Pad length', u: 'm', def: 0.45 }, { k: 'padW', l: 'Pad width', u: 'm', def: 0.45 }, { k: 'padD', l: 'Pad depth', u: 'm', def: 0.6 },
      { k: 'bolts', l: 'Bolts per stump', def: 2 }, { k: 'antcaps', l: 'Ant caps', t: 'bool', def: true },
      MIX_FIELD('pad'),
    ],
    compute: (p, ctx, el) => {
      const auto = (ceilN(num(p.W) / num(p.rowSp, 1.8)) + 1) * (ceilN(num(p.L) / num(p.sp, 1.8)) + 1);
      const n = num(p.n) > 0 ? num(p.n) : auto;
      const note = num(p.n) > 0 ? `${n} stumps` : `${ceilN(num(p.W) / num(p.rowSp, 1.8)) + 1} rows × ${ceilN(num(p.L) / num(p.sp, 1.8)) + 1} stumps`;
      const H = num(p.H), len = num(p.len, H) || H;
      const vol = n * num(p.padL) * num(p.padW) * num(p.padD);
      const out: TOLine[] = [
        timber(`stump.${slug(p.size || 'stump')}`, 'steel', 'Stumps', p.size || 'HWD 125x125', len, [dim(n, [H], note)], true),
        ...excavation(ctx, n, num(p.padL), num(p.padW), num(p.padD), el.name, vol),
        ...concrete(ctx, 'pad', vol, `${n} stump pads ${p.padL} × ${p.padW} × ${p.padD}`, p.mix),
      ];
      if (num(p.bolts) > 0) out.push(each('stump.bolts', 'steel', 'Bolts, nuts & washers (galvanised)', n * num(p.bolts), `${n} × ${p.bolts}`, 'M16 × 200'));
      if (p.antcaps) out.push(each('stump.antcap', 'steel', 'Ant caps', n, `${n} stumps`, 'galvanised'));
      return out;
    },
  },
  /* -------------------------------------------------------------- blockwork */
  {
    id: 'blockwork', trade: 'masonry', label: 'Blockwork walls', blurb: 'Concrete block walls with mortar and vertical bars',
    fields: [
      { k: 'L', l: 'Wall length', u: 'm', def: 10 }, { k: 'H', l: 'Wall height', u: 'm', def: 2.4 }, { k: 'ddt', l: 'Openings to deduct', u: 'm²', def: 0 },
      { k: 'block', l: 'Block', t: 'text', def: '200 series (390 × 190 × 190)' }, { k: 'barSp', l: 'Vertical bar spacing', u: 'm', def: 0.8 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 },
    ],
    compute: (p, ctx, el) => {
      const L = num(p.L), H = num(p.H);
      const area = [dim(1, [L, H], el.name), ...(num(p.ddt) > 0 ? [dim(1, [num(p.ddt)], 'openings', true)] : [])];
      const A = Math.max(0, L * H - num(p.ddt));
      const out = [
        line('mas.blocks', 'masonry', 'Concrete blocks', 'no', area.map(d => ({ ...d, q: r3(d.q * ctx.c.blocksPerM2), d: [...d.d, ctx.c.blocksPerM2] })), { size: p.block, orderUnit: 'blocks' }),
        line('conc.cement', 'concrete', 'Cement', 'kg', [dim(1, [r3(A), ctx.c.mortarBagsPerM2, ctx.c.bagKg], `${el.name} mortar`)], { size: `${ctx.c.bagKg} kg bag`, per: ctx.c.bagKg, orderUnit: 'bags' }),
        line('conc.sand', 'concrete', 'Sand', 'm³', [dim(1, [r3(A), ctx.c.mortarSandM3PerM2], `${el.name} mortar`)], { per: 0.5, bulk: true }),
      ];
      if (num(p.barSp) > 0) out.push(...rebar(ctx, ceilN(L / num(p.barSp)) + 1, H, 1, num(p.dia), `${el.name} vertical bars`));
      return out;
    },
  },
  /* -------------------------------------------------------- floor framing */
  {
    id: 'floorFrame', trade: 'carpentry', label: 'Raised timber floor', blurb: 'Bearers, joists and flooring over stumps',
    fields: [
      { k: 'L', l: 'Floor length', u: 'm', def: 10 }, { k: 'W', l: 'Floor width', u: 'm', def: 6 },
      { k: 'bearerSp', l: 'Bearer spacing', u: 'm', def: 1.8 }, { k: 'bearer', l: 'Bearer size', t: 'text', def: '150x75' },
      { k: 'joistSp', l: 'Joist spacing', u: 'm', def: 0.45 }, { k: 'joist', l: 'Joist size', t: 'text', def: '150x50' },
      { k: 'floor', l: 'Flooring', t: 'sel', def: 'Plywood 17 mm', opts: ['Plywood 17 mm', 'Plywood 19 mm', 'Plywood 21 mm', 'Tongue & groove boards', 'None'] },
    ],
    compute: (p, ctx, el) => {
      const L = num(p.L), W = num(p.W), rows = ceilN(W / num(p.bearerSp, 1.8)) + 1, nj = ceilN(L / num(p.joistSp, 0.45)) + 1;
      const out = [
        timber(`frm.bearer.${slug(p.bearer)}`, 'carpentry', 'Floor bearers', p.bearer, ctx.c.longLen, [dim(rows, [L], `${rows} rows @ ${p.bearerSp} m`)]),
        timber(`frm.joist.${slug(p.joist)}`, 'carpentry', 'Floor joists', p.joist, ctx.c.longLen, [dim(nj, [W], `${nj} joists @ ${p.joistSp} m`)]),
      ];
      if (p.floor === 'Tongue & groove boards') out.push(line('flr.tg', 'carpentry', 'Tongue & groove flooring', 'm', [dim(1, [L, W, r3(1 / 0.09)], 'area ÷ 90 mm cover')], { size: '100x25 T&G', per: ctx.c.timberLen, orderUnit: 'lengths' }));
      else if (p.floor !== 'None') out.push(line(`flr.ply.${slug(p.floor)}`, 'carpentry', `Structural flooring ${p.floor}`, 'm²', [dim(1, [L, W], 'floor area')], { size: '2400 × 1200', per: ctx.c.sheetM2, orderUnit: 'sheets' }));
      out.push(nails(ctx, rows * L + nj * W, el.name));
      return out;
    },
  },
  /* ------------------------------------------------------------ wall framing */
  {
    id: 'walls', trade: 'carpentry', label: 'Walls: framing, linings & cladding', blurb: 'Stud walls with plates, noggins, bracing, linings, cladding, skirting and cornice. Openings come from the Doors & windows list.',
    fields: [
      { k: 'rows', l: 'Wall runs', t: 'rows', cols: [{ k: 'name', l: 'Wall', t: 'text', def: 'Wall' }, { k: 'type', l: 'Type', t: 'sel', def: 'external', opts: ['external', 'internal'] }, { k: 'length', l: 'Length (m)', def: 3 }], def: [{ name: 'External walls', type: 'external', length: 32 }, { name: 'Internal walls', type: 'internal', length: 9 }] },
      { k: 'H', l: 'Wall height', u: 'm', def: 2.4 }, { k: 'rakedLm', l: 'Extra stud length for raked / gable walls', u: 'm', def: 0 },
      { k: 'studSize', l: 'Stud & plate size', t: 'text', def: '75x50' }, { k: 'nogRows', l: 'Noggin rows', def: 2 }, { k: 'topPlates', l: 'Top plates', def: 1 },
      { k: 'brace', l: 'Strap bracing', t: 'bool', def: true },
      { k: 'lining', l: 'Wall lining', t: 'sel', def: 'Plywood 4 mm', opts: ['Plywood 4 mm', 'Plywood 6 mm', 'Plywood 7 mm', 'Fibre cement 6 mm', 'Plasterboard 10 mm', 'None'] },
      { k: 'lineExtInside', l: 'Line inside of external walls', t: 'bool', def: true }, { k: 'lineIntBoth', l: 'Line both sides of internal walls', t: 'bool', def: true },
      { k: 'coverStrips', l: 'Cover strips at sheet joints', t: 'bool', def: true },
      { k: 'cladding', l: 'External cladding', t: 'sel', def: 'Weatherboard', opts: ['Weatherboard', 'Shiplap (TGVJ)', 'Fibre cement sheet', 'Plywood sheet', 'Metal sheet (V-crimp)', 'None'] },
      { k: 'cladCover', l: 'Weatherboard / shiplap cover', u: 'm', def: 0.15 }, { k: 'gableClad', l: 'Gable / extra cladding area', u: 'm²', def: 0 },
      { k: 'skirting', l: 'Skirting', t: 'bool', def: true }, { k: 'cornice', l: 'Cornice / quad', t: 'bool', def: true },
    ],
    compute: (p, ctx, el) => {
      const c = ctx.c, rows = p.rows || [], H = num(p.H, 2.4), size = p.studSize || '75x50', len = c.timberLen;
      const extL = r3(sumRows(rows.filter((r: any) => r.type !== 'internal'), r => num(r.length)));
      const intL = r3(sumRows(rows.filter((r: any) => r.type === 'internal'), r => num(r.length)));
      const MG = r3(extL + intL), sp = c.studSpacing, nog = num(p.nogRows, c.nogRows);
      const ops = openingsFor(ctx, el);
      const doors = ops.filter(o => o.type === 'door');
      const out: TOLine[] = [];
      // Studs: v26f sheet method — (whole wall ÷ spacing, rounded up, + 1) × height − one opening height per opening.
      const nStuds = ceilN(MG / sp) + 1;
      const studDims = [dim(nStuds, [H], `${MG} m ÷ ${sp} → ${nStuds} studs`)];
      if (num(p.rakedLm) > 0) studDims.push(dim(1, [num(p.rakedLm)], 'raked / gable walls'));
      for (const o of ops) studDims.push(dim(o.n, [o.h], `${o.label} opening`, true));
      if (ctx.s.jackStuds) for (const o of ops) { studDims.push(dim(o.n * 2, [H], `${o.label}: trimmer studs`)); if (o.type === 'door') studDims.push(dim(o.n * 2, [o.h], `${o.label}: jack studs`)); }
      out.push(timber(`frm.studs.${slug(size)}`, 'carpentry', 'Wall studs', size, len, studDims));
      out.push(timber(`frm.topplate.${slug(size)}`, 'carpentry', 'Top plate', size, len, [dim(num(p.topPlates, 1), [MG], 'all walls')]));
      out.push(timber(`frm.botplate.${slug(size)}`, 'carpentry', 'Bottom plate', size, len, [dim(1, [MG], 'all walls'), ...doors.map(o => dim(o.n, [o.w], `${o.label} doorway`, true))]));
      out.push(timber(`frm.noggins.${slug(size)}`, 'carpentry', 'Noggins', size, len, [dim(nog, [MG], `${nog} rows`), ...doors.map(o => dim(o.n * (nog - 1), [o.w], `${o.label} doorway`, true))]));
      if (ctx.s.lintels) for (const o of ops) out.push(timber(`frm.lintel.${slug(lintelSize(o.w))}`, 'carpentry', 'Lintels (2 pieces each)', lintelSize(o.w), len, [dim(o.n * 2, [r3(o.w + 0.3)], `${o.label} ${mm(o.w)} wide`)], true));
      if (p.brace && MG > 0) {
        const nb = ceilN(extL / 3) + ceilN(intL / 6);
        out.push(line('frm.strap', 'carpentry', 'Wall strap bracing', 'm', [dim(nb, [r3(Math.hypot(2.7, H))], `${nb} diagonals`)], { size: '30 mm × 30 m roll', per: c.strapRollM, orderUnit: 'rolls' }));
      }
      const framingLm = nStuds * H + MG * (num(p.topPlates, 1) + 1 + nog);
      out.push(nails(ctx, framingLm, el.name));
      // Linings
      const extFaces = p.lineExtInside ? 1 : 0, intFaces = p.lineIntBoth ? 2 : 1;
      if (p.lining !== 'None' && MG > 0) {
        const ld = [dim(extFaces, [extL, H], 'external walls, inside face'), dim(intFaces, [intL, H], `internal walls, ${intFaces === 2 ? 'both faces' : 'one face'}`)];
        for (const o of ops) ld.push(dim(o.n * (o.loc === 'internal' ? intFaces : extFaces), [o.w, o.h], `${o.label}`, true));
        const lin = line(`lin.${slug(p.lining)}`, 'linings', `Wall lining ${p.lining}`, 'm²', ld, { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' });
        out.push(lin);
        if (p.coverStrips) out.push(line('lin.coverstrip', 'linings', 'Cover strips at lining joints', 'm', [dim(1, [r3(lin.net / 1.2)], `${lin.net} m² ÷ 1.2 m sheet width`)], { size: '38x12', per: len, orderUnit: 'lengths' }));
        ctx.geo.intWallArea += lin.net;
      }
      if (p.cladding !== 'None' && extL > 0) {
        const cd = [dim(1, [extL, H], 'external walls')];
        if (num(p.gableClad) > 0) cd.push(dim(1, [num(p.gableClad)], 'gables / extra'));
        for (const o of ops.filter(o => o.loc !== 'internal')) cd.push(dim(o.n, [o.w, o.h], o.label, true));
        const area = line('x', 'linings', '', 'm²', cd).net;
        ctx.geo.extWallArea += area;
        if (p.cladding === 'Weatherboard' || p.cladding === 'Shiplap (TGVJ)') out.push(line(p.cladding === 'Weatherboard' ? 'clad.weatherboard' : 'clad.shiplap', 'linings', p.cladding === 'Weatherboard' ? 'Weatherboard cladding' : 'Shiplap (TGVJ) cladding', 'm', cd.map(d => ({ ...d, q: r3(d.q / num(p.cladCover, 0.15)), d: [...d.d, r3(1 / num(p.cladCover, 0.15))] })), { size: `150x25 × ${len} m`, per: len, orderUnit: 'lengths' }));
        else out.push(line(`clad.${slug(p.cladding)}`, 'linings', `External cladding ${p.cladding}`, 'm²', cd, { size: p.cladding.startsWith('Metal') ? '2.4 m sheet' : '2400 × 1200', per: p.cladding.startsWith('Metal') ? 1.8 : c.sheetM2, orderUnit: 'sheets' }));
      }
      if (p.skirting) out.push(timber('lin.skirting', 'linings', 'Skirting', '75x19', len, [dim(extFaces || 1, [extL], 'external walls, inside'), dim(intFaces, [intL], 'internal walls'), ...doors.map(o => dim(o.n * (o.loc === 'internal' ? intFaces : 1), [o.w], `${o.label} doorway`, true))]));
      if (p.cornice) out.push(timber('ceil.cornice', 'ceilings', 'Cornice / quad mould', '19 mm quad', len, [dim(extFaces || 1, [extL], 'external walls, inside'), dim(intFaces, [intL], 'internal walls')]));
      return out;
    },
  },
  /* ------------------------------------------------------ doors & windows */
  {
    id: 'openings', trade: 'joinery', label: 'Doors & windows', blurb: 'Door and window schedule: units, frames, hardware, louvres, flyscreen and security bars. Also feeds the wall deductions.',
    fields: [
      { k: 'rows', l: 'Schedule', t: 'rows', cols: [
        { k: 'type', l: 'Type', t: 'sel', def: 'door', opts: ['door', 'window'] }, { k: 'label', l: 'Mark', t: 'text', def: 'D1' },
        { k: 'w', l: 'Width (m)', def: 0.82 }, { k: 'h', l: 'Height (m)', def: 2.04 }, { k: 'n', l: 'No.', def: 1 },
        { k: 'loc', l: 'Where', t: 'sel', def: 'external', opts: ['external', 'internal'] },
        { k: 'style', l: 'Style', t: 'sel', def: 'Solid core', opts: ['Solid core', 'Hollow core', 'Glass panel', 'Louvre', 'Sliding', 'Fixed glass', 'Awning'] },
      ], def: [{ type: 'door', label: 'D1', w: 0.82, h: 2.04, n: 2, loc: 'external', style: 'Solid core' }, { type: 'door', label: 'D2', w: 0.82, h: 2.04, n: 3, loc: 'internal', style: 'Hollow core' }, { type: 'window', label: 'W1', w: 1.2, h: 0.9, n: 6, loc: 'external', style: 'Louvre' }] },
      { k: 'walls', l: 'Walls these openings are in', t: 'text', def: '', hint: 'Name of a Walls element (blank = the first one)' },
      { k: 'frameSize', l: 'Door & window frame', t: 'text', def: '150x38' }, { k: 'archSize', l: 'Architrave', t: 'text', def: '75x19' },
      { k: 'hinges', l: 'Hinge pairs per door', def: 1.5 }, { k: 'flyscreen', l: 'Flyscreen to windows', t: 'bool', def: true },
      { k: 'bars', l: 'Security bars to windows', t: 'bool', def: true }, { k: 'barSp', l: 'Bar spacing', u: 'm', def: 0.12 },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, ops = readOpenings(p), out: TOLine[] = [];
      const doors = ops.filter(o => o.type === 'door'), wins = ops.filter(o => o.type !== 'door');
      for (const o of doors) out.push(each(`door.${slug(o.style)}.${mm(o.w)}x${mm(o.h)}`, 'joinery', `Door ${o.style}`, o.n, `${o.label} ${o.loc}`, `${mm(o.h)} × ${mm(o.w)} mm`));
      if (doors.length) {
        out.push(timber(`door.frame.${slug(p.frameSize)}`, 'joinery', 'Door frames (jambs & head)', p.frameSize, c.timberLen, doors.map(o => dim(o.n, [r3(2 * o.h + o.w)], `${o.label}`))));
        out.push(timber('door.stops', 'joinery', 'Door stops', '38x12', c.timberLen, doors.map(o => dim(o.n, [r3(2 * o.h + o.w)], `${o.label}`))));
        out.push(timber(`door.arch.${slug(p.archSize)}`, 'joinery', 'Architraves', p.archSize, c.timberLen, doors.map(o => dim(o.n * (o.loc === 'internal' ? 2 : 1), [r3(2 * o.h + o.w)], `${o.label} ${o.loc === 'internal' ? 'both faces' : 'inside face'}`))));
        const n = doors.reduce((s, o) => s + o.n, 0);
        out.push(line('door.hinges', 'joinery', 'Butt hinges 100 mm', 'pairs', [dim(n, [num(p.hinges, 1.5)], `${n} doors`)], { noWaste: true, orderUnit: 'pairs', per: 1 }));
        const ext = doors.filter(o => o.loc !== 'internal').reduce((s, o) => s + o.n, 0), int = n - ext;
        if (ext) out.push(each('door.deadlock', 'joinery', 'Deadlock (external doors)', ext, `${ext} external doors`));
        if (int) out.push(each('door.passage', 'joinery', 'Passage set (internal doors)', int, `${int} internal doors`));
        out.push(each('door.handle', 'joinery', 'Door handle / pull', n, `${n} doors`));
        for (const o of doors) ctx.geo.doorArea += o.n * 2 * o.w * o.h;
      }
      for (const o of wins) {
        if (o.style === 'Louvre') {
          const cols = ceilN(o.w / 0.62), blades = Math.max(2, Math.round(o.h / 0.1125));
          out.push(line(`win.louvreframe.${blades}`, 'joinery', `Louvre frames ${blades}-blade`, 'pairs', [dim(o.n, [cols], `${o.label}: ${cols} bays`)], { noWaste: true, orderUnit: 'pairs', per: 1 }));
          out.push(line('win.blades', 'joinery', 'Louvre glass blades 610 mm', 'no', [dim(o.n * cols, [blades], `${o.label}: ${blades} blades per bay`)], { size: '610 × 150 × 5 mm' }));
        } else out.push(each(`win.${slug(o.style)}.${mm(o.w)}x${mm(o.h)}`, 'joinery', `Window ${o.style}`, o.n, `${o.label}`, `${mm(o.h)} × ${mm(o.w)} mm`));
      }
      if (wins.length) {
        out.push(timber(`win.frame.${slug(p.frameSize)}`, 'joinery', 'Window frames & sills', p.frameSize, c.timberLen, wins.map(o => dim(o.n, [r3(2 * (o.w + o.h))], `${o.label}`))));
        if (p.flyscreen) out.push(line('win.flyscreen', 'joinery', 'Flyscreen mesh 1220 mm wide', 'm²', wins.map(o => dim(o.n, [o.w, o.h], o.label)), { size: '1220 mm × 30 m roll', per: 1.22, orderUnit: 'm' }));
        if (p.bars) out.push(line('win.bars', 'joinery', 'Security bars 16 mm round', 'm', wins.map(o => { const nb = Math.max(1, ceilN(o.w / num(p.barSp, 0.12)) - 1); return dim(o.n * nb, [o.h], `${o.label}: ${nb} bars`); }), { size: `16 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
      }
      for (const o of ops) ctx.geo.trimLm += o.n * 2 * (o.w + o.h);
      return out;
    },
  },
  /* ------------------------------------------------------------- roof section */
  {
    id: 'roof', trade: 'roofing', label: 'Roof section', blurb: 'One part of the roof: gable, dutch gable, hip, skillion, flat, canopy or verandah. Add as many sections as the building has.',
    fields: [
      { k: 'type', l: 'Roof type', t: 'sel', def: 'Gable', opts: ['Gable', 'Dutch gable', 'Hip', 'Skillion', 'Flat (low pitch)', 'Canopy', 'Verandah'] },
      { k: 'L', l: 'Length (along ridge)', u: 'm', def: 10 }, { k: 'W', l: 'Span (wall to wall)', u: 'm', def: 6 },
      { k: 'pitch', l: 'Pitch', u: '°', def: 22.5 }, { k: 'eaves', l: 'Eaves overhang', u: 'm', def: 0.6 }, { k: 'gableOH', l: 'Gable overhang', u: 'm', def: 0.3 },
      { k: 'gablet', l: 'Dutch gable: gablet depth', u: 'm', def: 1.2 },
      { k: 'framing', l: 'Framing', t: 'sel', def: 'Trusses', opts: ['Trusses', 'Rafters', 'Beams & rafters'] },
      { k: 'spacing', l: 'Truss / rafter spacing', u: 'm', def: 0.9 }, { k: 'rafter', l: 'Rafter / chord size', t: 'text', def: '100x50' }, { k: 'web', l: 'Truss web size', t: 'text', def: '75x50' },
      { k: 'purlinSp', l: 'Purlin spacing', u: 'm', def: 0.9 }, { k: 'purlin', l: 'Purlin size', t: 'text', def: '75x50' },
      { k: 'sheet', l: 'Roof sheet', t: 'sel', def: 'Corrugated', opts: ['Corrugated', 'V-crimp', 'Trimdek', 'Clear sheet'] }, { k: 'cover', l: 'Sheet cover width', u: 'm', def: 0.762 },
      { k: 'fascia', l: 'Fascia & barge size', t: 'text', def: '150x25' }, { k: 'gutter', l: 'Gutters', t: 'bool', def: true }, { k: 'dp', l: 'Downpipes', def: 2 }, { k: 'dpLen', l: 'Each downpipe length', u: 'm', def: 3 },
      { k: 'sisal', l: 'Sisalation', t: 'bool', def: true }, { k: 'chicken', l: 'Chicken wire under sisalation', t: 'bool', def: true }, { k: 'strap', l: 'Roof strap bracing', t: 'bool', def: true },
      { k: 'attached', l: 'High side fixed to a wall (apron flashing)', t: 'bool', def: false }, { k: 'valley', l: 'Valley length where it meets another roof', u: 'm', def: 0 },
      { k: 'ceiling', l: 'Ceiling under this roof', t: 'sel', def: 'Flat ceiling', opts: ['Flat ceiling', 'Raked ceiling', 'None (rooms set their own)'] },
      { k: 'ceilSheet', l: 'Ceiling lining', t: 'sel', def: 'Plywood 4 mm', opts: ['Plywood 4 mm', 'Plywood 7 mm', 'Fibre cement 4.5 mm', 'Plasterboard 10 mm'] }, { k: 'batten', l: 'Ceiling batten size', t: 'text', def: '50x50' },
      { k: 'soffit', l: 'Line the eaves (soffit)', t: 'bool', def: true },
    ],
    compute: (p, ctx, el) => roofLines(p, ctx, el),
  },
  /* ------------------------------------------------------------------ stairs */
  {
    id: 'stairs', trade: 'carpentry', label: 'Stairs', blurb: 'Timber or concrete stairs: risers worked out from the total rise, with stringers, treads, handrails and balustrade',
    fields: [
      { k: 'material', l: 'Stairs in', t: 'sel', def: 'Timber', opts: ['Timber', 'Concrete'] }, { k: 'n', l: 'How many flights', def: 1 },
      { k: 'rise', l: 'Total rise (ground to floor)', u: 'm', def: 1.2 }, { k: 'W', l: 'Stair width', u: 'm', def: 1.0 },
      { k: 'maxRiser', l: 'Max riser', u: 'm', def: 0.18 }, { k: 'going', l: 'Going (tread depth)', u: 'm', def: 0.25 },
      { k: 'closed', l: 'Closed risers', t: 'bool', def: false }, { k: 'rails', l: 'Handrail sides', def: 2 }, { k: 'balusters', l: 'Balusters', t: 'bool', def: true },
      { k: 'stringer', l: 'Stringer size', t: 'text', def: '250x50' }, { k: 'tread', l: 'Tread size', t: 'text', def: '250x38' }, { k: 'rail', l: 'Handrail size', t: 'text', def: '75x50' },
      MIX_FIELD('member'),
    ],
    compute: (p, ctx, el) => {
      const c = ctx.c, f = num(p.n, 1), rise = num(p.rise), W = num(p.W), risers = Math.max(1, ceilN(rise / num(p.maxRiser, 0.18))), treads = risers - 1;
      const run = treads * num(p.going, 0.25), slope = Math.hypot(rise, run), note = `${risers} risers of ${mm(rise / risers)} mm, ${treads} treads`;
      if (p.material === 'Concrete') {
        const vol = f * W * (treads * num(p.going, 0.25) * (rise / risers) / 2 + 0.15 * slope);
        return [
          line('form.stairs', 'concrete', 'Formwork to stairs', 'm²', [dim(f, [W, r3(slope)], 'soffit'), dim(f * risers, [W, r3(rise / risers)], 'riser faces'), dim(f * 2, [r3(slope), 0.3], 'sides')], { size: '17 mm formply', per: c.formplyM2, orderUnit: 'sheets' }),
          ...rebar(ctx, f, slope, Math.max(2, ceilN(W / 0.2)), 12, `${el.name} (${note})`),
          ...concrete(ctx, 'member', vol, `${el.name}: ${note}`, p.mix),
          ...(num(p.rails) > 0 ? [line('stair.rail.steel', 'steel', 'Steel handrail (galvanised pipe)', 'm', [dim(f * num(p.rails), [r3(slope + 0.3)], 'handrails')], { size: `32 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' })] : []),
        ];
      }
      const nStr = W > 1.2 ? 3 : 2, out = [
        timber(`stair.stringer.${slug(p.stringer)}`, 'carpentry', 'Stair stringers', p.stringer, c.longLen, [dim(f * nStr, [r3(slope + 0.3)], note)], true),
        timber(`stair.tread.${slug(p.tread)}`, 'carpentry', 'Stair treads', p.tread, c.timberLen, [dim(f * treads, [W], note)]),
      ];
      if (p.closed) out.push(timber('stair.riser', 'carpentry', 'Stair risers (closed)', '200x25', c.timberLen, [dim(f * risers, [W], note)]));
      if (num(p.rails) > 0) {
        out.push(timber(`stair.rail.${slug(p.rail)}`, 'carpentry', 'Handrails', p.rail, c.longLen, [dim(f * num(p.rails), [r3(slope + 0.3)], 'handrails')], true));
        if (p.balusters) { const nb = ceilN(slope / 0.12); out.push(timber('stair.baluster', 'carpentry', 'Balusters', '50x50', c.timberLen, [dim(f * num(p.rails) * nb, [0.9], `${nb} per side @ 120 mm`)])); }
      }
      out.push(each('stair.bolts', 'carpentry', 'Stair bolts / tread brackets', f * treads * 2, note, 'M12 galvanised'));
      return out;
    },
  },
  /* ------------------------------------------------------- verandah / deck */
  {
    id: 'deck', trade: 'carpentry', label: 'Verandah / deck floor', blurb: 'Open deck with bearers, joists, decking boards, posts and balustrade',
    fields: [
      { k: 'L', l: 'Length', u: 'm', def: 6 }, { k: 'W', l: 'Width', u: 'm', def: 2.4 },
      { k: 'bearerSp', l: 'Bearer spacing', u: 'm', def: 1.8 }, { k: 'joistSp', l: 'Joist spacing', u: 'm', def: 0.45 },
      { k: 'board', l: 'Decking board', t: 'text', def: '100x25' }, { k: 'boardCover', l: 'Board cover incl. gap', u: 'm', def: 0.105 },
      { k: 'posts', l: 'Roof posts', def: 0 }, { k: 'postH', l: 'Post height', u: 'm', def: 2.7 }, { k: 'postSize', l: 'Post size', t: 'text', def: '100x100' },
      { k: 'balLen', l: 'Balustrade length', u: 'm', def: 0 },
    ],
    compute: (p, ctx, el) => {
      const c = ctx.c, L = num(p.L), W = num(p.W), rows = ceilN(W / num(p.bearerSp, 1.8)) + 1, nj = ceilN(L / num(p.joistSp, 0.45)) + 1;
      const out = [
        timber('frm.bearer.150x75', 'carpentry', 'Floor bearers', '150x75', c.longLen, [dim(rows, [L], `${el.name}: ${rows} rows`)]),
        timber('frm.joist.150x50', 'carpentry', 'Floor joists', '150x50', c.longLen, [dim(nj, [W], `${el.name}: ${nj} joists`)]),
        line(`deck.board.${slug(p.board)}`, 'carpentry', 'Decking boards', 'm', [dim(1, [L, W, r3(1 / num(p.boardCover, 0.105))], `${el.name}: area ÷ cover`)], { size: `${p.board} × ${c.timberLen} m`, per: c.timberLen, orderUnit: 'lengths' }),
      ];
      if (num(p.posts) > 0) out.push(timber(`deck.post.${slug(p.postSize)}`, 'carpentry', 'Verandah posts', p.postSize, c.timberLen, [dim(num(p.posts), [num(p.postH)], el.name)], true));
      if (num(p.balLen) > 0) {
        out.push(timber('deck.rail', 'carpentry', 'Balustrade rails (top & bottom)', '75x50', c.timberLen, [dim(2, [num(p.balLen)], 'rails')]));
        out.push(timber('stair.baluster', 'carpentry', 'Balusters', '50x50', c.timberLen, [dim(ceilN(num(p.balLen) / 0.12), [0.9], '@ 120 mm')]));
      }
      out.push(nails(ctx, rows * L + nj * W, el.name));
      return out;
    },
  },
  /* -------------------------------------------------- rooms & floor finishes */
  {
    id: 'rooms', trade: 'floorfin', label: 'Rooms & finishes', blurb: 'Each room: floor finish, wet-area tiles, ceiling (if not from the roof) and paint',
    fields: [
      { k: 'rows', l: 'Rooms', t: 'rows', cols: [
        { k: 'name', l: 'Room', t: 'text', def: 'Room' }, { k: 'L', l: 'L (m)', def: 3 }, { k: 'W', l: 'W (m)', def: 3 }, { k: 'H', l: 'Ceiling H (m)', def: 2.4 },
        { k: 'floor', l: 'Floor', t: 'sel', def: 'None', opts: ['None', 'Ceramic tiles', 'Vinyl', 'Laminate (clip-lock)', 'Sealed ply'] },
        { k: 'wet', l: 'Wet area', t: 'bool', def: false }, { k: 'tileH', l: 'Wall tile H (m)', def: 0 },
        { k: 'ceiling', l: 'Ceiling', t: 'sel', def: 'From roof', opts: ['From roof', 'Plywood 4 mm', 'Plywood 7 mm', 'Fibre cement 4.5 mm', 'None'] },
        { k: 'paint', l: 'Paint', t: 'bool', def: true },
      ], def: [] },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, rows = (p.rows || []).map((r: any) => ({ ...r, L: num(r.L), W: num(r.W), H: num(r.H, 2.4), tileH: num(r.tileH) }));
      const out: TOLine[] = [];
      const tiles = rows.filter((r: any) => r.floor === 'Ceramic tiles'), vinyl = rows.filter((r: any) => r.floor === 'Vinyl'), laminate = rows.filter((r: any) => r.floor === 'Laminate (clip-lock)'), sealed = rows.filter((r: any) => r.floor === 'Sealed ply');
      const wallT = rows.filter((r: any) => r.tileH > 0);
      if (tiles.length || wallT.length) {
        const td = [...tiles.map((r: any) => dim(1, [r.L, r.W], `${r.name} floor`)), ...wallT.map((r: any) => dim(2, [r.L + r.W, r.tileH], `${r.name} walls`))];
        out.push(line('fin.tiles', 'floorfin', 'Ceramic tiles', 'm²', td, { size: `300 × 300 (${c.tileCartonM2} m²/carton)`, per: c.tileCartonM2, orderUnit: 'cartons' }));
        out.push(line('fin.adhesive', 'floorfin', 'Tile adhesive 20 kg', 'm²', td, { per: c.adhesiveBagM2, orderUnit: 'bags' }));
        out.push(line('fin.grout', 'floorfin', 'Tile grout', 'm²', td, { size: '5 kg bag (≈ 15 m²)', per: 15, orderUnit: 'bags' }));
        out.push(line('fin.spacers', 'floorfin', 'Tile spacers 5 mm', 'm²', td, { size: 'pack of 500', per: 25, orderUnit: 'packs' }));
      }
      const wet = rows.filter((r: any) => r.wet);
      if (wet.length) out.push(line('fin.waterproof', 'floorfin', 'Waterproofing to wet areas', 'm²', wet.map((r: any) => dim(1, [r.L + 0.3, r.W + 0.3], `${r.name} floor + 150 mm upturn`)), { size: '4 L (≈ 4 m² 2 coats)', per: 4, orderUnit: 'cans' }));
      if (vinyl.length) out.push(line('fin.vinyl', 'floorfin', 'Vinyl floor covering 2 m wide', 'm²', vinyl.map((r: any) => dim(1, [r.L, r.W], r.name)), { size: '2 m wide roll', per: 2, orderUnit: 'm' }));
      if (laminate.length) {
        out.push(line('fin.laminate', 'floorfin', 'Laminated clip-lock flooring', 'm²', laminate.map((r: any) => dim(1, [r.L, r.W], r.name)), { size: 'pack ≈ 2.2 m²', per: 2.2, orderUnit: 'packs' }));
        out.push(line('fin.underlay', 'floorfin', 'Flooring underlay', 'm²', laminate.map((r: any) => dim(1, [r.L, r.W], r.name)), { size: 'roll ≈ 15 m²', per: 15, orderUnit: 'rolls' }));
      }
      if (sealed.length) out.push(line('fin.floorseal', 'painting', 'Floor sealer (clear)', 'm²', sealed.map((r: any) => dim(2, [r.L, r.W], `${r.name}, 2 coats`)), { size: `${c.paintCanL} L`, per: c.paintCoverage * c.paintCanL, orderUnit: 'cans' }));
      const ceil = rows.filter((r: any) => r.ceiling !== 'From roof' && r.ceiling !== 'None');
      for (const kind of Array.from(new Set(ceil.map((r: any) => r.ceiling))) as string[]) {
        const rs = ceil.filter((r: any) => r.ceiling === kind);
        out.push(line(`ceil.${slug(kind)}`, 'ceilings', `Ceiling lining ${kind}`, 'm²', rs.map((r: any) => dim(1, [r.L, r.W], r.name)), { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' }));
        out.push(timber('ceil.batten.50x50', 'ceilings', 'Ceiling battens', '50x50', c.timberLen, rs.map((r: any) => { const n = ceilN(r.W / c.battenSpacing) + 1; return dim(n, [r.L], `${r.name}: ${n} rows`); })));
      }
      // Inside wall paint comes from the Walls lining area; ceilings under a roof section are counted there.
      for (const r of rows) if (r.paint && r.ceiling !== 'None' && r.ceiling !== 'From roof') ctx.geo.ceilingArea += r.L * r.W;
      return out;
    },
  },
  /* --------------------------------------------------------------- plumbing */
  {
    id: 'plumbing', trade: 'plumbing', label: 'Plumbing & drainage', blurb: 'Fixtures, water supply, drainage, tanks and septic',
    fields: [
      { k: 'wc', l: 'Toilets (WC suites)', def: 1 }, { k: 'basin', l: 'Hand basins', def: 1 }, { k: 'sink', l: 'Kitchen sinks', def: 1 }, { k: 'shower', l: 'Showers', def: 1 },
      { k: 'laundry', l: 'Laundry tubs', def: 0 }, { k: 'gardenTap', l: 'Garden taps', def: 1 }, { k: 'hws', l: 'Hot water units', def: 0 },
      { k: 'tank', l: 'Water tanks', def: 1 }, { k: 'tankL', l: 'Tank size', u: 'L', def: 9000 }, { k: 'septic', l: 'Septic tanks', def: 1 },
      { k: 'waterLm', l: 'Water pipe length (0 = allow per fixture)', u: 'm', def: 0 }, { k: 'drainMain', l: 'Main drain run to septic', u: 'm', def: 10 },
      { k: 'waterPipe', l: 'Water pipe', t: 'text', def: '20 mm PVC pressure' },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, n = (k: string) => num(p[k]), out: TOLine[] = [];
      const fixtures: [string, string, string][] = [['wc', 'WC suite (pan, cistern, seat)', 'plb.wc'], ['basin', 'Hand basin', 'plb.basin'], ['sink', 'Kitchen sink & bench top', 'plb.sink'], ['shower', 'Shower set (rose & mixer)', 'plb.shower'], ['laundry', 'Laundry tub', 'plb.laundry'], ['hws', 'Hot water unit', 'plb.hws'], ['septic', 'Septic tank', 'plb.septic']];
      for (const [k, d, key] of fixtures) if (n(k) > 0) out.push(each(key, 'plumbing', d, n(k), `${n(k)} × ${d}`));
      if (n('tank') > 0) out.push(each('plb.tank', 'plumbing', 'Water tank', n('tank'), 'tanks', `${num(p.tankL)} L`));
      const taps = n('basin') + n('sink') + n('laundry') + n('gardenTap');
      if (taps) out.push(each('plb.taps', 'plumbing', 'Taps / mixers', taps, `basins ${n('basin')} + sinks ${n('sink')} + laundry ${n('laundry')} + garden ${n('gardenTap')}`));
      const wastes = n('basin') + n('sink') + n('laundry') + n('shower');
      if (wastes) out.push(each('plb.traps', 'plumbing', 'Waste outlets & traps', wastes, 'basins, sinks, tubs, showers'));
      if (n('wc')) out.push(each('plb.wcconn', 'plumbing', 'WC pan connector & flexible hose', n('wc'), 'per WC'));
      const fx = n('wc') + wastes + n('gardenTap') + n('hws');
      if (fx) {
        const wl = n('waterLm') > 0 ? [dim(1, [n('waterLm')], 'measured run')] : [dim(fx, [c.waterPipePerFixture], `${fx} fixtures × ${c.waterPipePerFixture} m allowance`)];
        out.push(line('plb.waterpipe', 'plumbing', 'Water supply pipe', 'm', wl, { size: `${p.waterPipe} × ${c.waterPipeLen} m`, per: c.waterPipeLen, orderUnit: 'lengths' }));
        out.push(each('plb.waterfit', 'plumbing', 'Water fittings (elbows, tees, valves)', fx * 6, `${fx} fixtures × 6`));
      }
      if (n('wc') || n('drainMain')) out.push(line('plb.dwv100', 'plumbing', 'DWV drain pipe 100 mm', 'm', [dim(n('wc'), [c.drainPipePerFixture], 'WC branches'), dim(1, [n('drainMain')], 'main run')], { size: `100 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
      if (wastes) out.push(line('plb.dwv50', 'plumbing', 'DWV waste pipe 50 mm', 'm', [dim(wastes, [c.drainPipePerFixture], 'waste branches')], { size: `50 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
      if (n('wc') + wastes) out.push(each('plb.dwvfit', 'plumbing', 'DWV fittings (junctions, bends, caps)', (n('wc') + wastes) * 3 + 2, 'per fixture × 3 + inspection'));
      if (fx) out.push(each('plb.glue', 'plumbing', 'PVC solvent cement & primer', Math.max(1, ceilN(fx * 9 / 40)), '≈ 40 joints per can', '500 mL'));
      return out;
    },
  },
  /* -------------------------------------------------------------- electrical */
  {
    id: 'electrical', trade: 'electrical', label: 'Electrical', blurb: 'Lights, power points, switches, fans, cable, conduit and switchboard',
    fields: [
      { k: 'lights', l: 'Light points', def: 6 }, { k: 'ptsD', l: 'Double power points', def: 6 }, { k: 'ptsS', l: 'Single power points', def: 0 },
      { k: 'switches', l: 'Switches (0 = 1 per 2 lights)', def: 0 }, { k: 'fans', l: 'Ceiling fans', def: 0 }, { k: 'ext', l: 'External lights', def: 2 },
      { k: 'smoke', l: 'Smoke alarms', def: 1 }, { k: 'mains', l: 'Mains cable to meter', u: 'm', def: 15 }, { k: 'solar', l: 'Solar system', t: 'bool', def: false },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, n = (k: string) => num(p[k]), sw = n('switches') > 0 ? n('switches') : Math.ceil((n('lights') + n('fans')) / 2), out: TOLine[] = [];
      const items: [string, string, number][] = [['ele.light', 'Light fitting (LED)', n('lights')], ['ele.gpo2', 'Double power point', n('ptsD')], ['ele.gpo1', 'Single power point', n('ptsS')], ['ele.switch', 'Light switch', sw], ['ele.fan', 'Ceiling fan', n('fans')], ['ele.ext', 'External light', n('ext')], ['ele.smoke', 'Smoke alarm', n('smoke')]];
      for (const [k, d, q] of items) if (q > 0) out.push(each(k, 'electrical', d, q, d));
      const lightPts = n('lights') + n('fans') + n('ext') + n('smoke') + sw, powerPts = n('ptsD') + n('ptsS');
      if (lightPts) out.push(line('ele.cable15', 'electrical', 'TPS cable 1.5 mm² (lighting)', 'm', [dim(lightPts, [c.cablePerPoint], `${lightPts} lighting points`)], { size: `${c.cableRollM} m roll`, per: c.cableRollM, orderUnit: 'rolls' }));
      if (powerPts) out.push(line('ele.cable25', 'electrical', 'TPS cable 2.5 mm² (power)', 'm', [dim(powerPts, [c.cablePerPoint], `${powerPts} power points`)], { size: `${c.cableRollM} m roll`, per: c.cableRollM, orderUnit: 'rolls' }));
      if (lightPts + powerPts) {
        out.push(line('ele.conduit', 'electrical', 'Conduit 20 mm', 'm', [dim(lightPts + powerPts, [c.conduitPerPoint], 'all points')], { size: `20 mm × ${c.conduitLen} m`, per: c.conduitLen, orderUnit: 'lengths' }));
        out.push(each('ele.box', 'electrical', 'Flush boxes / mounting blocks', powerPts + sw, 'power points + switches'));
        const circuits = Math.ceil(lightPts / 10) + Math.ceil(powerPts / 8);
        out.push(each('ele.db', 'electrical', 'Switchboard with main switch & RCD', 1, 'one board'));
        out.push(each('ele.mcb', 'electrical', 'Circuit breakers', circuits, `${Math.ceil(lightPts / 10)} lighting + ${Math.ceil(powerPts / 8)} power circuits`));
        out.push(each('ele.earth', 'electrical', 'Earth stake & earth cable', 1, 'one'));
      }
      if (n('mains') > 0) out.push(line('ele.mains', 'electrical', 'Mains cable 16 mm²', 'm', [dim(1, [n('mains')], 'to meter')], { per: 1, orderUnit: 'm' }));
      if (p.solar) out.push(each('ele.solar', 'electrical', 'Solar system (panels, inverter, batteries)', 1, 'one system', undefined, 'item'));
      return out;
    },
  },
  /* ---------------------------------------------------------------- painting */
  {
    id: 'painting', trade: 'painting', label: 'Painting', late: true, blurb: 'Works out paint from the walls, cladding, ceilings, doors and trims already in this take-off',
    fields: [
      { k: 'int', l: 'Inside walls', t: 'bool', def: true }, { k: 'ceil', l: 'Ceilings', t: 'bool', def: true }, { k: 'ext', l: 'Outside walls', t: 'bool', def: true },
      { k: 'trim', l: 'Trims, frames & doors (gloss)', t: 'bool', def: true }, { k: 'coats', l: 'Finish coats', def: 2 },
      { k: 'extraInt', l: 'Extra inside area', u: 'm²', def: 0 }, { k: 'extraExt', l: 'Extra outside area', u: 'm²', def: 0 },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, g = ctx.geo, coats = num(p.coats, 2), out: TOLine[] = [];
      const per = c.paintCoverage * c.paintCanL, o = { size: `${c.paintCanL} L can`, per, orderUnit: 'cans' };
      const intA = p.int ? r3(g.intWallArea + num(p.extraInt)) : 0, ceilA = p.ceil ? r3(g.ceilingArea) : 0, extA = p.ext ? r3(g.extWallArea + num(p.extraExt)) : 0;
      const trimA = p.trim ? r3(g.trimLm * 0.15 + g.doorArea) : 0;
      const sealer = [intA && dim(1, [intA], 'inside walls'), ceilA && dim(1, [ceilA], 'ceilings'), extA && dim(1, [extA], 'outside walls')].filter(Boolean) as DimRow[];
      if (sealer.length) out.push(line('pnt.sealer', 'painting', 'Sealer undercoat (1 coat)', 'm²', sealer, o));
      if (intA) out.push(line('pnt.int', 'painting', 'Interior wall paint', 'm²', [dim(coats, [intA], `inside walls, ${coats} coats`)], o));
      if (ceilA) out.push(line('pnt.ceil', 'painting', 'Ceiling paint', 'm²', [dim(coats, [ceilA], `ceilings, ${coats} coats`)], o));
      if (extA) out.push(line('pnt.ext', 'painting', 'Exterior paint (weathershield)', 'm²', [dim(coats, [extA], `outside walls, ${coats} coats`)], o));
      if (trimA) out.push(line('pnt.trim', 'painting', 'Gloss enamel (trims, frames, doors)', 'm²', [dim(coats, [trimA], `trims ${r3(g.trimLm)} m × 0.15 + doors ${r3(g.doorArea)} m²`)], o));
      if (out.length) out.push(each('pnt.sundries', 'painting', 'Brushes, rollers, filler, sandpaper', 1, 'allowance', undefined, 'item'));
      return out;
    },
  },
  /* ---------------------------------------------------------- external works */
  {
    id: 'fence', trade: 'external', label: 'Fencing', blurb: 'Chain-mesh fence with galvanised posts set in concrete, and gates',
    fields: [
      { k: 'L', l: 'Fence length', u: 'm', def: 50 }, { k: 'H', l: 'Height', u: 'm', def: 1.8 }, { k: 'sp', l: 'Post spacing', u: 'm', def: 2.5 },
      { k: 'post', l: 'Post', t: 'text', def: 'Galv pipe 50 mm' }, { k: 'bags', l: 'Cement bags per post', def: 1, hint: 'Some builders use up to 3½ bags per post' },
      { k: 'roll', l: 'Mesh roll length', u: 'm', def: 15 }, { k: 'gates', l: 'Gates', def: 1 },
    ],
    compute: (p, ctx) => {
      const L = num(p.L), posts = ceilN(L / num(p.sp, 2.5)) + 1 + num(p.gates) * 2;
      return [
        line('ext.fencepost', 'external', 'Fence posts', 'm', [dim(posts, [num(p.H) + 0.6], `${posts} posts (incl. gate posts) + 0.6 m in ground`)], { size: `${p.post} × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }),
        line('ext.mesh', 'external', 'Chain mesh', 'm', [dim(1, [L], 'fence length')], { size: `${num(p.H)} m high × ${p.roll} m roll`, per: num(p.roll, 15), orderUnit: 'rolls' }),
        line('ext.toprail', 'external', 'Top rail', 'm', [dim(1, [L], 'fence length')], { size: `32 mm pipe × ${ctx.c.barLen} m`, per: ctx.c.barLen, orderUnit: 'lengths' }),
        line('ext.wire', 'external', 'Tension wire', 'm', [dim(2, [L], 'top & bottom')], { size: '100 m roll', per: 100, orderUnit: 'rolls' }),
        line('conc.cement', 'concrete', 'Cement', 'kg', [dim(posts, [num(p.bags), ctx.c.bagKg], `${posts} posts × ${p.bags} bags`)], { size: `${ctx.c.bagKg} kg bag`, per: ctx.c.bagKg, orderUnit: 'bags' }),
        ...(num(p.gates) > 0 ? [each('ext.gate', 'external', 'Gate (frame, mesh, hinges, latch)', num(p.gates), 'gates')] : []),
      ];
    },
  },
  {
    id: 'path', trade: 'external', label: 'Paths, aprons & driveways', blurb: 'Concrete paths and aprons around the building',
    fields: [{ k: 'L', l: 'Length', u: 'm', def: 10 }, { k: 'W', l: 'Width', u: 'm', def: 1.0 }, { k: 'thick', l: 'Thickness', u: 'm', def: 0.075 }, { k: 'mesh', l: 'Mesh', t: 'bool', def: false }, MIX_FIELD('path')],
    compute: (p, ctx, el) => {
      const L = num(p.L), W = num(p.W), t = num(p.thick);
      return [
        line('form.edge', 'concrete', 'Edge formwork to slab', 'm²', [dim(2, [L, Math.max(t, 0.1)], `${el.name} edges`)], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }),
        ...(p.mesh ? [line('reo.mesh', 'concrete', 'Reinforcing mesh F62', 'm²', [dim(1, [L, W], el.name)], { size: 'sheet', per: ctx.c.meshSheetM2, orderUnit: 'sheets' })] : []),
        ...concrete(ctx, 'path', L * W * t, `${el.name} ${L} × ${W} × ${t}`, p.mix),
      ];
    },
  },
  /* ---------------------------------------------------------------- clean-up */
  {
    id: 'cleanup', trade: 'cleanup', label: 'Clean-up & handover', blurb: 'Final clean, rubbish removal and handover',
    fields: [{ k: 'rows', l: 'Items', t: 'rows', cols: [{ k: 'item', l: 'Item', t: 'text', def: '' }, { k: 'unit', l: 'Unit', t: 'text', def: 'item' }, { k: 'qty', l: 'Qty', def: 1 }], def: CLEANUP_ROWS }],
    compute: listRows('cln', 'cleanup'),
  },
  /* -------------------------------------------------------------- manual */
  {
    id: 'manual', trade: 'carpentry', label: 'Manual take-off', blurb: 'Your own dimension-paper lines for anything the rules do not cover',
    fields: [{ k: 'rows', l: 'Lines', t: 'rows', cols: [
      { k: 'desc', l: 'Description', t: 'text', def: '' }, { k: 'size', l: 'Size', t: 'text', def: '' },
      { k: 'trade', l: 'Trade', t: 'sel', def: 'carpentry', opts: ['prelims', 'site', 'excav', 'concrete', 'masonry', 'steel', 'carpentry', 'roofing', 'joinery', 'linings', 'ceilings', 'floorfin', 'plumbing', 'electrical', 'painting', 'external', 'cleanup'] },
      { k: 'unit', l: 'Unit', t: 'text', def: 'm' }, { k: 't', l: 'Times', def: 1 }, { k: 'd1', l: 'Dim 1', def: 1 }, { k: 'd2', l: 'Dim 2', def: 1 }, { k: 'd3', l: 'Dim 3', def: 1 },
      { k: 'ddt', l: 'Deduct', t: 'bool', def: false }, { k: 'per', l: 'Per stock unit', def: 0 }, { k: 'orderUnit', l: 'Order unit', t: 'text', def: '' },
    ], def: [] }],
    compute: (p) => {
      const groups = new Map<string, any[]>();
      for (const r of p.rows || []) { if (!r.desc) continue; const k = `man.${slug(r.desc)}.${slug(r.size || '')}`; groups.set(k, [...(groups.get(k) || []), r]); }
      return Array.from(groups.entries()).map(([key, rs]) => {
        const r0 = rs[0], per = num(r0.per);
        return line(key, (r0.trade || 'carpentry') as TradeId, r0.desc, r0.unit || 'm', rs.map(r => dim(num(r.t, 1), [num(r.d1, 1), num(r.d2, 1), num(r.d3, 1)], r.size || r.desc, !!r.ddt)), { size: r0.size || undefined, ...(per > 0 ? { per, orderUnit: r0.orderUnit || 'lengths' } : {}) });
      });
    },
  },
];

export const kindById = (id: string) => KINDS.find(k => k.id === id);

/* ------------------------------------------------------------ openings links */
export interface Opening { type: string; label: string; w: number; h: number; n: number; loc: string; style: string }
function readOpenings(p: Record<string, any>): Opening[] {
  return (p.rows || []).map((r: any) => ({ type: r.type === 'window' ? 'window' : 'door', label: r.label || (r.type === 'window' ? 'W' : 'D'), w: num(r.w), h: num(r.h), n: num(r.n, 1), loc: r.loc === 'internal' ? 'internal' : 'external', style: r.style || '' }))
    .filter((o: Opening) => o.n > 0 && o.w > 0 && o.h > 0);
}
/** Openings that sit in a given Walls element (by name; blank = first Walls element). */
export function openingsFor(ctx: Ctx, walls: TOElement): Opening[] {
  const allWalls = ctx.elements.filter(e => e.kind === 'walls');
  const isFirst = allWalls[0]?.id === walls.id;
  return ctx.elements.filter(e => e.kind === 'openings').filter(e => {
    const target = String(e.params.walls || '').trim().toLowerCase();
    return target ? target === walls.name.trim().toLowerCase() : isFirst;
  }).flatMap(e => readOpenings(e.params));
}

/* ------------------------------------------------------------------- roofs */
function roofLines(p: Record<string, any>, ctx: Ctx, el: TOElement): TOLine[] {
  const c = ctx.c, type = String(p.type || 'Gable'), L = num(p.L), W = num(p.W), eav = num(p.eaves), gOH = num(p.gableOH);
  const single = ['Skillion', 'Flat (low pitch)', 'Canopy', 'Verandah'].includes(type), hipped = type === 'Hip' || type === 'Dutch gable';
  const pitch = rad(Math.max(1, num(p.pitch, single ? 5 : 22.5))), cos = Math.cos(pitch), tan = Math.tan(pitch);
  const Lp = hipped ? L + 2 * eav : L + 2 * gOH, Wp = W + 2 * eav;
  const name = el.name, out: TOLine[] = [];
  const slope = single ? Wp / cos : Wp / 2 / cos;
  let area: number, ridge = 0, hips = 0, barge = 0, fascia: number, planes = single ? 1 : 2;
  const geomDims: DimRow[] = [];
  if (single) {
    area = Lp * slope; barge = 2 * slope; fascia = Lp * (p.attached ? 1 : 2);
    geomDims.push(dim(1, [r3(Lp), r3(slope)], `${type}: ${r3(Lp)} m × slope ${r3(slope)} m`));
  } else if (type === 'Gable') {
    area = 2 * Lp * slope; ridge = Lp; barge = 4 * slope; fascia = 2 * Lp;
    geomDims.push(dim(2, [r3(Lp), r3(slope)], `gable: 2 planes × ${r3(Lp)} m × slope ${r3(slope)} m`));
  } else {
    area = (Lp * Wp) / cos; const run = Wp / 2, hipLen = Math.sqrt(2 * run * run + (run * tan) ** 2);
    const g = type === 'Dutch gable' ? Math.min(num(p.gablet, 1.2), run * 0.9) : 0;
    ridge = Math.max(0, Lp - Wp) + 2 * g; hips = 4 * hipLen * (1 - g / run); barge = type === 'Dutch gable' ? 4 * (g / cos) : 0; fascia = 2 * (Lp + Wp);
    planes = 4;
    geomDims.push(dim(1, [r3(Lp), r3(Wp), r3(1 / cos)], `${type}: plan ${r3(Lp)} × ${r3(Wp)} ÷ cos ${num(p.pitch)}°`));
  }
  // Framing
  const sp = num(p.spacing, c.trussSpacing), n = ceilN(L / sp) + 1, rafter = p.rafter || '100x50';
  if (p.framing === 'Trusses' && !single) {
    const chord = 2 * slope + W;
    out.push({ ...each('roof.trusses', 'roofing', 'Roof trusses (count, for prefab orders)', n, `${name}: ${L} m ÷ ${sp} + 1`), info: true });
    out.push(timber(`roof.chord.${slug(rafter)}`, 'carpentry', 'Truss chords (top & bottom)', rafter, c.longLen, [dim(n, [r3(chord)], `${name}: 2 × ${r3(slope)} + ${W}`)]));
    out.push(timber(`roof.web.${slug(p.web || '75x50')}`, 'carpentry', 'Truss webs', p.web || '75x50', c.timberLen, [dim(n, [r3(chord * c.webFactor)], `${name}: ${c.webFactor * 100}% of chords`)]));
  } else {
    out.push(timber(`roof.rafter.${slug(rafter)}`, 'carpentry', 'Rafters', rafter, c.longLen, [dim(n * (single ? 1 : 2), [r3(slope)], `${name}: ${n} pairs @ ${sp} m`)], true));
    if (!single && p.ceiling !== 'Raked ceiling') out.push(timber(`roof.cjoist.${slug(rafter)}`, 'carpentry', 'Ceiling joists / ties', rafter, c.longLen, [dim(n, [W], name)]));
    if (ridge > 0) out.push(timber(`roof.ridgeboard.${slug(rafter)}`, 'carpentry', 'Ridge board', rafter, c.longLen, [dim(1, [r3(ridge)], name)]));
    if (p.framing === 'Beams & rafters') out.push(timber('roof.beam.150x50', 'carpentry', 'Roof beams', '150x50', c.longLen, [dim(2, [r3(Lp)], `${name}: front & back beams`)]));
  }
  if (hips > 0) out.push(timber(`roof.hip.${slug(rafter)}`, 'carpentry', 'Hip rafters', rafter, c.longLen, [dim(1, [r3(hips)], `${name}: 4 hips`)]));
  const purlinLm = hipped ? area / num(p.purlinSp, c.purlinSpacing) : (ceilN(slope / num(p.purlinSp, c.purlinSpacing)) + 1) * Lp * planes;
  out.push(timber(`roof.purlin.${slug(p.purlin || '75x50')}`, 'carpentry', 'Purlins / roof battens', p.purlin || '75x50', c.timberLen, [dim(1, [r3(purlinLm)], hipped ? `${name}: area ÷ ${p.purlinSp} m` : `${name}: ${ceilN(slope / num(p.purlinSp, c.purlinSpacing)) + 1} rows × ${r3(Lp)} m × ${planes}`)]));
  out.push(timber(`roof.fascia.${slug(p.fascia || '150x25')}`, 'carpentry', 'Fascia board', p.fascia || '150x25', c.timberLen, [dim(1, [r3(fascia)], `${name} eaves`)]));
  if (barge > 0) out.push(timber(`roof.barge.${slug(p.fascia || '150x25')}`, 'carpentry', 'Barge board', p.fascia || '150x25', c.timberLen, [dim(1, [r3(barge)], `${name} gable ends`)]));
  ctx.geo.trimLm += fascia + barge;
  // Sheeting
  const cover = num(p.cover, 0.762), sheet = String(p.sheet || 'Corrugated');
  if (hipped) out.push(line(`roof.sheetlm.${slug(sheet)}`, 'roofing', `Roof sheeting ${sheet} (cut to length)`, 'm', [dim(1, [r3(area), r3(1 / cover)], `${name}: ${r3(area)} m² ÷ ${cover} m cover`)], { size: 'zincalume, cut lengths', per: 1, orderUnit: 'm' }));
  else {
    const across = ceilN(Lp / cover), len = Math.ceil((slope + 0.05) * 10) / 10;
    out.push(line(`roof.sheet.${slug(sheet)}.${len}`, 'roofing', `Roof sheets ${sheet}`, 'sheets', [dim(across, [planes], `${name}: ${r3(Lp)} m ÷ ${cover} m cover × ${planes} side(s)`)], { size: `${len} m long`, per: 1, orderUnit: 'sheets' }));
  }
  ;[...geomDims].forEach(d => { d.note = `${d.note} (area ${r3(area)} m²)`; });
  if (ridge > 0 || hips > 0) out.push(line('roof.ridgecap', 'roofing', 'Ridge & hip capping', 'm', [dim(1, [r3(ridge + hips)], `${name}: ridge ${r3(ridge)} + hips ${r3(hips)}`)], { size: '2.4 m piece', per: c.ridgeCapLen, orderUnit: 'lengths' }));
  if (barge > 0) out.push(line('roof.bargemould', 'roofing', 'Barge mould', 'm', [dim(1, [r3(barge)], name)], { size: '2.4 m piece', per: c.mouldLen, orderUnit: 'lengths' }));
  if (p.attached) out.push(line('roof.apron', 'roofing', 'Apron flashing to wall', 'm', [dim(1, [r3(Lp)], name)], { size: '2.4 m piece', per: c.mouldLen, orderUnit: 'lengths' }));
  if (num(p.valley) > 0) out.push(line('roof.valley', 'roofing', 'Valley gutter / flashing', 'm', [dim(1, [num(p.valley)], `${name} junction`)], { size: '2.4 m piece', per: c.mouldLen, orderUnit: 'lengths' }));
  if (p.gutter) {
    const gl = single ? Lp : fascia;
    out.push(line('roof.gutter', 'roofing', 'Gutter', 'm', [dim(1, [r3(gl)], name)], { size: `${c.gutterLen} m length`, per: c.gutterLen, orderUnit: 'lengths' }));
    out.push(each('roof.gutterbracket', 'roofing', 'Gutter brackets', ceilN(gl / 0.9) + 1, `${name} @ 900 mm`));
    if (num(p.dp) > 0) out.push(line('roof.downpipe', 'roofing', 'Downpipe 80 mm', 'm', [dim(num(p.dp), [num(p.dpLen, 3)], name)], { size: `80 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
  }
  const ad = [dim(1, [r3(area)], `${name} roof area`)];
  if (p.sisal) out.push(line('roof.sisal', 'roofing', 'Sisalation (double sided)', 'm²', ad, { size: `${c.sisalationRollM2} m² roll`, per: c.sisalationRollM2, orderUnit: 'rolls' }));
  if (p.chicken) out.push(line('roof.chicken', 'roofing', 'Chicken wire (supports sisalation)', 'm²', ad, { size: `${c.chickenWireRollM2} m² roll`, per: c.chickenWireRollM2, orderUnit: 'rolls' }));
  if (p.strap) out.push(line('roof.strap', 'roofing', 'Roof strap bracing', 'm', [dim(2 * planes, [r3(Math.hypot(Lp, slope))], `${name}: 2 diagonals per plane`)], { size: '30 mm × 30 m roll', per: c.strapRollM, orderUnit: 'rolls' }));
  out.push(line('roof.screws', 'roofing', 'Roofing screws', 'no', [dim(1, [r3(area), c.roofScrewsM2], `${name}: ${c.roofScrewsM2} per m²`)], { size: 'box of 100', per: c.screwsPerBox, orderUnit: 'boxes' }));
  // Ceiling & soffits
  if (p.ceiling !== 'None (rooms set their own)') {
    const raked = p.ceiling === 'Raked ceiling', cw = raked ? (single ? W / cos : W / cos) : W;
    out.push(line(`ceil.${slug(p.ceilSheet || 'Plywood 4 mm')}`, 'ceilings', `Ceiling lining ${p.ceilSheet || 'Plywood 4 mm'}`, 'm²', [dim(1, [L, r3(cw)], `${name}${raked ? ' (raked)' : ''}`)], { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' }));
    const rows = ceilN(cw / c.battenSpacing) + 1;
    out.push(timber(`ceil.batten.${slug(p.batten || '50x50')}`, 'ceilings', 'Ceiling battens', p.batten || '50x50', c.timberLen, [dim(rows, [L], `${name}: ${rows} rows @ ${c.battenSpacing} m`)]));
    ctx.geo.ceilingArea += L * cw;
  }
  if (p.soffit && eav > 0) {
    const sl = single ? Lp : fascia;
    out.push(line(`ceil.soffit`, 'ceilings', 'Eaves lining (soffit) fibre cement', 'm²', [dim(1, [r3(sl), eav], `${name} eaves`)], { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' }));
  }
  if (out.length && geomDims.length) out.unshift(line(`roof.area.${slug(name)}`, 'roofing', `Roof area: ${name}`, 'm²', geomDims, { noWaste: true, info: true }));
  return out;
}
