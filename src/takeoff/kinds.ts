/**
 * Take-Off element kinds: the inputs each kind asks for and the rules that turn them into
 * dimension-paper lines. Rules follow the owner's own v26f take-off sheet (times × dimension = quantity,
 * minus deductions, ÷ stock length, rounded up) and fill the gaps his sheet left open.
 */
import { TOElement, TOLine, TradeId, DimRow } from './model';
import {
  Ctx, Kind, findRef, r3, num, ceilN, rad, mm, slug, dim, line, timber, each, MIX_FIELD, concrete, excavation, rebar, nails, lintelSize, sumRows,
} from './lib';
export * from './lib';
import { applyTips } from './tips';
import { electrical, plumbing, septic } from './services';
import { cabinets } from './joinery';
import { sketchupKind } from './sketchup';

/* --------------------------------------------------------------- the kinds */
const OPENING_STYLES = ['Solid core', 'Hollow core', 'Glass panel', 'Louvre', 'Sliding', 'Bi-fold', 'Steel', 'Casement', 'Awning', 'Fixed glass'];

const WALL_LININGS = ['Plywood 4 mm', 'Plywood 6 mm', 'Plywood 7 mm', 'Fibre cement 6 mm', 'Plasterboard 10 mm', 'None'];
const WALL_CLADS = ['Weatherboard', 'Shiplap (TGVJ)', 'Fibre cement sheet', 'Plywood sheet', 'Metal sheet (V-crimp)', 'None'];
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
      { k: 'perim', l: 'Perimeter (0 = 2 × (L + W))', u: 'm', def: 0, hint: 'Type the real edge length for L-shaped slabs. Edge formwork and a linked edge beam use it.' },
      MIX_FIELD('slab'),
    ],
    compute: (p, ctx) => {
      const L = num(p.L), W = num(p.W), A = L * W, t = num(p.thick), P = slabPerimeter(p);
      const out: TOLine[] = [];
      if (num(p.fill) > 0) out.push(line('site.fill', 'excav', 'Hardcore fill, placed and compacted', 'm³', [dim(1, [L, W, num(p.fill)], 'under slab')], { per: 0.5, bulk: true }));
      if (num(p.sand) > 0) out.push(line('conc.sandbed', 'concrete', 'Sand bed under slab', 'm³', [dim(1, [L, W, num(p.sand)], 'under slab')], { per: 0.5, bulk: true }));
      if (p.membrane) out.push(line('conc.membrane', 'concrete', 'Plastic membrane (Visqueen)', 'm²', [dim(1, [L + 0.6, W + 0.6], 'slab + 300 mm turn-ups')], { size: '0.2 mm, 2 m × 100 m roll', per: ctx.c.membraneRollM2, orderUnit: 'rolls' }));
      if (p.termite) out.push(line('conc.termite', 'concrete', 'Termite treatment to ground', 'm²', [dim(1, [L, W], 'slab area')], { noWaste: true, per: 1, orderUnit: 'm²' }));
      if (p.mesh) out.push(line('reo.mesh', 'concrete', 'Reinforcing mesh F62', 'm²', [dim(1, [L, W], 'slab area')], { size: 'sheet', per: ctx.c.meshSheetM2, orderUnit: 'sheets' }));
      if (p.chairs) out.push(line('reo.chairs', 'concrete', 'Bar chairs', 'no', [dim(1, [r3(A / ctx.c.chairM2)], `${r3(A)} m² ÷ ${ctx.c.chairM2}`)], { size: 'bag of 100', per: ctx.c.chairsPerBag, orderUnit: 'bags' }));
      out.push(line('form.edge', 'concrete', 'Edge formwork to slab', 'm²', [dim(1, [r3(P), Math.max(t, 0.1)], 'slab edges (perimeter)')], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }));
      out.push(...concrete(ctx, 'slab', L * W * t, `Slab ${L} × ${W} × ${t}`, p.mix));
      return out;
    },
  },
  {
    id: 'edgeBeam', trade: 'concrete', label: 'Edge beam / strip footing', blurb: 'Continuous footings and slab edge beams with bars',
    fields: [
      { k: 'slab', l: 'Follow slab edge', t: 'ref', ref: ['slab'], def: '', hint: 'Pick a slab: the length is its perimeter + the extra beams below. Blank = type the length.' },
      { k: 'L', l: 'Total length', u: 'm', def: 32, when: p => !p.slab, hint: 'Typed length (used when no slab is picked)' },
      { k: 'extra', l: 'Extra beams (internal thickenings)', u: 'm', def: 0, when: p => !!p.slab },
      { k: 'W', l: 'Width', u: 'm', def: 0.3 }, { k: 'D', l: 'Depth', u: 'm', def: 0.4 },
      { k: 'bars', l: 'Main bars', def: 4 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 }, { k: 'ligDia', l: 'Ligature size', u: 'mm', def: 6 }, { k: 'ligSp', l: 'Ligature spacing', u: 'm', def: 0.3 },
      { k: 'excavate', l: 'Excavate for it', t: 'bool', def: true }, { k: 'formwork', l: 'Formwork both sides', t: 'bool', def: false },
      MIX_FIELD('footing'),
    ],
    compute: (p, ctx, el) => {
      const slab = findRef(ctx.elements, p.slab, ['slab']);
      const L = slab ? r3(slabPerimeter(slab.params) + num(p.extra)) : num(p.L), W = num(p.W), D = num(p.D), vol = L * W * D;
      const name = slab ? `${el.name} (${slab.name} perimeter ${r3(slabPerimeter(slab.params))} m${num(p.extra) ? ` + ${num(p.extra)} m extra` : ''})` : el.name;
      const out: TOLine[] = [];
      if (p.excavate) out.push(...excavation(ctx, 1, L, W, D, name, vol));
      if (p.formwork) out.push(line('form.sides', 'concrete', 'Formwork to sides of footings', 'm²', [dim(2, [L, D], name)], { size: '17 mm formply', per: ctx.c.formplyM2, orderUnit: 'sheets' }));
      out.push(...rebar(ctx, 1, L, num(p.bars), num(p.dia), name, { w: W, h: D, ligDia: num(p.ligDia), ligSp: num(p.ligSp) }));
      out.push(...concrete(ctx, 'footing', vol, `${name} ${L} × ${W} × ${D}`, p.mix));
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
    id: 'stumps', trade: 'steel', label: 'Stumps / posts on pads', blurb: 'Groups of stumps or posts (main floor, verandah, balcony, roof posts), each with its own layout, height, size and pad. Sloping sites too.',
    fields: [
      { k: 'groups', l: 'Stump groups', t: 'rows', hint: 'One row per group. Grid = rows × stumps worked out from the floor size; Count = a number you type (off-grid stumps). Sloping site: give the low and high side lengths and every row gets its own length.', cols: [
        { k: 'name', l: 'Group', t: 'text', def: 'Main floor' },
        { k: 'layout', l: 'Layout', t: 'sel', def: 'Grid', opts: ['Grid', 'Count'] },
        { k: 'L', l: 'Floor L (m)', def: 10, when: r => r.layout !== 'Count' }, { k: 'W', l: 'Floor W (m)', def: 6, when: r => r.layout !== 'Count' },
        { k: 'n', l: 'No.', def: 4, when: r => r.layout === 'Count' },
        { k: 'H', l: 'Length (m)', def: 2, hint: 'Whole stump length incl. the part in the pad. On a slope: the low side.' },
        { k: 'H2', l: 'High side length (m)', def: 0, more: true, when: r => r.layout !== 'Count', hint: '0 = level site. Otherwise lengths step evenly from the first row to the last.' },
        { k: 'rowSp', l: 'Row spacing (m)', def: 1.8, more: true, when: r => r.layout !== 'Count' }, { k: 'sp', l: 'Spacing along rows (m)', def: 1.8, more: true, when: r => r.layout !== 'Count' },
        { k: 'material', l: 'Material', t: 'sel', def: 'Timber', opts: ['Timber', 'Steel', 'Precast concrete'], more: true },
        { k: 'size', l: 'Size', t: 'text', def: 'HWD 125x125', more: true }, { k: 'len', l: 'Stock length (0 = auto)', def: 0, more: true },
        { k: 'padL', l: 'Pad L (m)', def: 0.45, more: true }, { k: 'padW', l: 'Pad W (m)', def: 0.45, more: true }, { k: 'padD', l: 'Pad D (m)', def: 0.6, more: true },
        { k: 'bolts', l: 'Bolts per stump', def: 2, more: true }, { k: 'antcaps', l: 'Ant caps', t: 'bool', def: true, more: true },
        { k: 'brace', l: 'Sub-floor bracing (tall stumps)', t: 'bool', def: false, more: true },
      ], def: [{ name: 'Main floor', layout: 'Grid', L: 10, W: 6, n: 4, H: 2, H2: 0, rowSp: 1.8, sp: 1.8, material: 'Timber', size: 'HWD 125x125', len: 0, padL: 0.45, padW: 0.45, padD: 0.6, bolts: 2, antcaps: true, brace: false }] },
      MIX_FIELD('pad'),
    ],
    upgrade: (p) => {
      if (Array.isArray(p.groups)) return p;
      // Before v6.1 one element was one rectangular grid at one height.
      const g = { name: 'Main floor', layout: num(p.n) > 0 ? 'Count' : 'Grid', L: num(p.L, 10), W: num(p.W, 6), n: num(p.n) || 4, H: num(p.H, 2), H2: 0, rowSp: num(p.rowSp, 1.8), sp: num(p.sp, 1.8),
        material: 'Timber', size: p.size || 'HWD 125x125', len: num(p.len, 0), padL: num(p.padL, 0.45), padW: num(p.padW, 0.45), padD: num(p.padD, 0.6), bolts: num(p.bolts, 2), antcaps: p.antcaps !== false, brace: false };
      const { n, L, W, rowSp, sp, H, size, len, padL, padW, padD, bolts, antcaps, ...rest } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
      return { ...rest, groups: [g] };
    },
    compute: (p, ctx, el) => {
      const out: TOLine[] = [];
      // Same size from a different stock length gets its own summary row (keys stay as before v6.1 otherwise)
      const firstLen = new Map<string, number>();
      for (const g of (p.groups || []) as Record<string, any>[]) {
        const key = `${g.material || 'Timber'}|${slug(String(g.size || ''))}`, len = stumpStock(g);
        if (!firstLen.has(key)) firstLen.set(key, len);
        out.push(...stumpGroup(g, ctx, el.name, p.mix, firstLen.get(key) !== len));
      }
      return out;
    },
  },
  /* -------------------------------------------------------------- blockwork */
  {
    id: 'blockwork', trade: 'masonry', label: 'Blockwork walls', blurb: 'Concrete block walls with mortar and vertical bars',
    fields: [
      { k: 'L', l: 'Wall length', u: 'm', def: 10 }, { k: 'H', l: 'Wall height', u: 'm', def: 2.4 },
      { k: 'ddt', l: 'Other openings to deduct', u: 'm²', def: 0, hint: 'Doors and windows that pick this wall in their schedule are deducted by themselves' },
      { k: 'lintels', l: 'Precast lintel over each opening', t: 'bool', def: true },
      { k: 'block', l: 'Block', t: 'text', def: '200 series (390 × 190 × 190)' }, { k: 'barSp', l: 'Vertical bar spacing', u: 'm', def: 0.8 }, { k: 'dia', l: 'Bar size', u: 'mm', def: 12 },
    ],
    compute: (p, ctx, el) => {
      const L = num(p.L), H = num(p.H), ops = openingsFor(ctx, el);
      const area = [dim(1, [L, H], el.name), ...ops.map(o => dim(o.n, [o.w, o.h], `${o.label} (schedule)`, true)), ...(num(p.ddt) > 0 ? [dim(1, [num(p.ddt)], 'other openings', true)] : [])];
      const A = Math.max(0, line('x', 'masonry', '', 'm²', area).net);
      const out = [
        line('mas.blocks', 'masonry', 'Concrete blocks', 'no', area.map(d => ({ ...d, q: r3(d.q * ctx.c.blocksPerM2), d: [...d.d, ctx.c.blocksPerM2] })), { size: p.block, orderUnit: 'blocks' }),
        line('conc.cement', 'concrete', 'Cement', 'kg', [dim(1, [r3(A), ctx.c.mortarBagsPerM2, ctx.c.bagKg], `${el.name} mortar`)], { size: `${ctx.c.bagKg} kg bag`, per: ctx.c.bagKg, orderUnit: 'bags' }),
        line('conc.sand', 'concrete', 'Sand', 'm³', [dim(1, [r3(A), ctx.c.mortarSandM3PerM2], `${el.name} mortar`)], { per: 0.5, bulk: true }),
      ];
      if (num(p.barSp) > 0) out.push(...rebar(ctx, ceilN(L / num(p.barSp)) + 1, H, 1, num(p.dia), `${el.name} vertical bars`));
      if (p.lintels) for (const o of ops) out.push(each(`mas.lintel.${mm(o.w + 0.4)}`, 'masonry', 'Precast concrete lintel', o.n, `${o.label}: ${mm(o.w)} opening + 200 mm bearing each end`, `${mm(o.w + 0.4)} mm long`));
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
      { k: 'edgeJoist', l: 'Edge (boundary) joists along both sides', t: 'bool', def: true },
      { k: 'anchors', l: 'Framing anchors (joist to bearer)', t: 'bool', def: true },
    ],
    compute: (p, ctx, el) => {
      const L = num(p.L), W = num(p.W), rows = ceilN(W / num(p.bearerSp, 1.8)) + 1, nj = ceilN(L / num(p.joistSp, 0.45)) + 1;
      const out = [
        timber(`frm.bearer.${slug(p.bearer)}`, 'carpentry', 'Floor bearers', p.bearer, ctx.c.longLen, [dim(rows, [L], `${rows} rows @ ${p.bearerSp} m`)]),
        timber(`frm.joist.${slug(p.joist)}`, 'carpentry', 'Floor joists', p.joist, ctx.c.longLen, [dim(nj, [W], `${nj} joists @ ${p.joistSp} m`)]),
      ];
      if (p.floor === 'Tongue & groove boards') out.push(line('flr.tg', 'carpentry', 'Tongue & groove flooring', 'm', [dim(1, [L, W, r3(1 / 0.09)], 'area ÷ 90 mm cover')], { size: '100x25 T&G', per: ctx.c.timberLen, orderUnit: 'lengths' }));
      else if (p.floor !== 'None') out.push(line(`flr.ply.${slug(p.floor)}`, 'carpentry', `Structural flooring ${p.floor}`, 'm²', [dim(1, [L, W], 'floor area')], { size: '2400 × 1200', per: ctx.c.sheetM2, orderUnit: 'sheets' }));
      if (p.edgeJoist) out.push(timber(`frm.joist.${slug(p.joist)}`, 'carpentry', 'Floor joists', p.joist, ctx.c.longLen, [dim(2, [L], `${el.name}: edge joists both sides`)]));
      if (p.anchors) out.push(each('frm.anchor', 'carpentry', 'Framing anchors / triple grips', nj * rows, `${el.name}: ${nj} joists × ${rows} bearers`, 'galvanised'));
      out.push(nails(ctx, rows * L + nj * W + (p.edgeJoist ? 2 * L : 0), el.name));
      return out;
    },
  },
  /* ------------------------------------------------------------ wall framing */
  {
    id: 'walls', trade: 'carpentry', label: 'Walls: framing, linings & cladding', blurb: 'Stud walls with plates, noggins, bracing, linings, cladding, skirting and cornice. Each wall run can have its own height, lining and cladding. Openings come from the Doors & windows list.',
    fields: [
      { k: 'rows', l: 'Wall runs', t: 'rows', hint: 'More options: a different height, lining or cladding for this run (Default = the choices below).', cols: [
        { k: 'name', l: 'Wall', t: 'text', def: 'Wall' }, { k: 'type', l: 'Type', t: 'sel', def: 'external', opts: ['external', 'internal'] }, { k: 'length', l: 'Length (m)', def: 3 },
        { k: 'H', l: 'Height (0 = default)', def: 0, more: true },
        { k: 'lining', l: 'Lining', t: 'sel', def: 'Default', opts: ['Default', ...WALL_LININGS], more: true },
        { k: 'cladding', l: 'Cladding', t: 'sel', def: 'Default', opts: ['Default', ...WALL_CLADS], more: true, when: r => r.type !== 'internal' },
      ], def: [{ name: 'External walls', type: 'external', length: 32 }, { name: 'Internal walls', type: 'internal', length: 9 }] },
      { k: 'H', l: 'Wall height', u: 'm', def: 2.4 }, { k: 'rakedLm', l: 'Extra stud length for raked / gable walls', u: 'm', def: 0 },
      { k: 'studSize', l: 'Stud & plate size', t: 'text', def: '75x50' }, { k: 'nogRows', l: 'Noggin rows', def: 2 }, { k: 'topPlates', l: 'Top plates', def: 1 },
      { k: 'brace', l: 'Strap bracing', t: 'bool', def: true },
      { k: 'openFrame', l: 'Opening framing: sill trimmers & cripple studs', t: 'bool', def: false, tip: 'Tick to also count a sill trimmer under each window and short cripple studs below sills and above lintels (head height from the field below).' },
      { k: 'headH', l: 'Door & window head height', u: 'm', def: 2.1, when: p => !!p.openFrame, tip: 'Height of the top of doors and windows above the floor, in metres. Sets the cripple stud lengths.' },
      { k: 'lining', l: 'Wall lining', t: 'sel', def: 'Plywood 4 mm', opts: WALL_LININGS },
      { k: 'lineExtInside', l: 'Line inside of external walls', t: 'bool', def: true }, { k: 'lineIntBoth', l: 'Line both sides of internal walls', t: 'bool', def: true },
      { k: 'coverStrips', l: 'Cover strips at sheet joints', t: 'bool', def: true },
      { k: 'cladding', l: 'External cladding', t: 'sel', def: 'Weatherboard', opts: WALL_CLADS },
      { k: 'cladCover', l: 'Weatherboard / shiplap cover', u: 'm', def: 0.15 }, { k: 'gableClad', l: 'Gable / extra cladding area', u: 'm²', def: 0 },
      { k: 'skirting', l: 'Skirting', t: 'bool', def: true }, { k: 'cornice', l: 'Cornice / quad', t: 'bool', def: true },
    ],
    compute: (p, ctx, el) => {
      const c = ctx.c, H = num(p.H, 2.4), size = p.studSize || '75x50', len = c.timberLen;
      const rows = (p.rows || []).map((r: any) => ({ ...r, length: num(r.length), H: num(r.H) > 0 ? num(r.H) : H, internal: r.type === 'internal',
        lining: !r.lining || r.lining === 'Default' ? p.lining : r.lining, cladding: !r.cladding || r.cladding === 'Default' ? p.cladding : r.cladding }));
      const extL = r3(sumRows(rows.filter((r: any) => !r.internal), r => r.length));
      const intL = r3(sumRows(rows.filter((r: any) => r.internal), r => r.length));
      const MG = r3(extL + intL), sp = c.studSpacing, nog = num(p.nogRows, c.nogRows);
      const ops = openingsFor(ctx, el);
      const doors = ops.filter(o => o.type === 'door');
      const out: TOLine[] = [];
      // Studs: v26f sheet method — (whole wall ÷ spacing, rounded up, + 1) × height − one opening height per opening.
      // v6.1: runs with their own height are counted the same way, one group per height.
      const heights = Array.from(new Set(rows.map((r: any) => r.H))) as number[];
      const studDims: DimRow[] = [];
      let framingLm = 0;
      for (const h of heights.length ? heights : [H]) {
        const Lg = r3(sumRows(rows.filter((r: any) => r.H === h), r => r.length));
        const ns = ceilN(Lg / sp) + 1;
        studDims.push(dim(ns, [h], `${heights.length > 1 ? `walls ${h} m high: ` : ''}${Lg} m ÷ ${sp} → ${ns} studs`));
        framingLm += ns * h;
      }
      if (num(p.rakedLm) > 0) studDims.push(dim(1, [num(p.rakedLm)], 'raked / gable walls'));
      for (const o of ops) studDims.push(dim(o.n, [o.h], `${o.label} opening`, true));
      if (ctx.s.jackStuds) for (const o of ops) { studDims.push(dim(o.n * 2, [H], `${o.label}: trimmer studs`)); if (o.type === 'door') studDims.push(dim(o.n * 2, [o.h], `${o.label}: jack studs`)); }
      out.push(timber(`frm.studs.${slug(size)}`, 'carpentry', 'Wall studs', size, len, studDims));
      out.push(timber(`frm.topplate.${slug(size)}`, 'carpentry', 'Top plate', size, len, [dim(num(p.topPlates, 1), [MG], 'all walls')]));
      out.push(timber(`frm.botplate.${slug(size)}`, 'carpentry', 'Bottom plate', size, len, [dim(1, [MG], 'all walls'), ...doors.map(o => dim(o.n, [o.w], `${o.label} doorway`, true))]));
      out.push(timber(`frm.noggins.${slug(size)}`, 'carpentry', 'Noggins', size, len, [dim(nog, [MG], `${nog} rows`), ...doors.map(o => dim(o.n * (nog - 1), [o.w], `${o.label} doorway`, true))]));
      // v6.2: opening framing (matches the SketchUp wall's sill trimmers and cripples)
      if (p.openFrame && ops.length) {
        const head = num(p.headH, 2.1), wins = ops.filter(o => o.type === 'window');
        if (wins.length) out.push(timber(`frm.silltrim.${slug(size)}`, 'carpentry', 'Sill trimmers', size, len, wins.map(o => dim(o.n, [o.w], `${o.label} ${mm(o.w)} wide`))));
        const crip: DimRow[] = [];
        for (const o of ops) {
          const nc = Math.max(1, ceilN(o.w / sp) - 1);
          const above = r3(H - head - 0.2), below = r3(head - o.h);
          if (above > 0.05) crip.push(dim(o.n * nc, [above], `${o.label}: above lintel`));
          if (o.type === 'window' && below > 0.05) crip.push(dim(o.n * nc, [below], `${o.label}: below sill`));
        }
        if (crip.length) out.push(timber(`frm.cripple.${slug(size)}`, 'carpentry', 'Cripple studs', size, len, crip, true));
      }
      if (ctx.s.lintels) for (const o of ops) out.push(timber(`frm.lintel.${slug(lintelSize(o.w))}`, 'carpentry', 'Lintels (2 pieces each)', lintelSize(o.w), len, [dim(o.n * 2, [r3(o.w + 0.3)], `${o.label} ${mm(o.w)} wide`)], true));
      if (p.brace && MG > 0) {
        const nb = ceilN(extL / 3) + ceilN(intL / 6);
        out.push(line('frm.strap', 'carpentry', 'Wall strap bracing', 'm', [dim(nb, [r3(Math.hypot(2.7, H))], `${nb} diagonals`)], { size: '30 mm × 30 m roll', per: c.strapRollM, orderUnit: 'rolls' }));
      }
      framingLm += MG * (num(p.topPlates, 1) + 1 + nog);
      out.push(nails(ctx, framingLm, el.name));
      // Linings: one line per lining type; openings come off the element's own lining (or the biggest one).
      const extFaces = p.lineExtInside ? 1 : 0, intFaces = p.lineIntBoth ? 2 : 1;
      const linTypes = Array.from(new Set(rows.map((r: any) => r.lining).filter((x: string) => x && x !== 'None'))) as string[];
      const uniform = heights.length <= 1 && rows.every((r: any) => r.lining === p.lining);
      const linLines: TOLine[] = [];
      for (const lt of linTypes) {
        const rs = rows.filter((r: any) => r.lining === lt);
        const ld: DimRow[] = uniform
          ? [dim(extFaces, [extL, H], 'external walls, inside face'), dim(intFaces, [intL, H], `internal walls, ${intFaces === 2 ? 'both faces' : 'one face'}`)]
          : rs.map((r: any) => dim(r.internal ? intFaces : extFaces, [r.length, r.H], `${r.name || 'wall'} (${r.internal ? (intFaces === 2 ? 'both faces' : 'one face') : 'inside face'})`));
        linLines.push(line(`lin.${slug(lt)}`, 'linings', `Wall lining ${lt}`, 'm²', ld.filter(d => d.t > 0), { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' }));
      }
      if (linLines.length && MG > 0) {
        const target = linLines.find(l => l.key === `lin.${slug(p.lining)}`) || linLines.reduce((a, b) => (b.net > a.net ? b : a));
        for (const o of ops) target.dims.push(dim(o.n * (o.loc === 'internal' ? intFaces : extFaces), [o.w, o.h], `${o.label}`, true));
        target.net = r3(Math.max(0, target.dims.reduce((s2, x) => s2 + (x.ddt ? -x.q : x.q), 0)));
        for (const lin of linLines) {
          if (!(lin.net > 0)) continue;
          out.push(lin);
          if (p.coverStrips) out.push(line('lin.coverstrip', 'linings', 'Cover strips at lining joints', 'm', [dim(1, [r3(lin.net / 1.2)], `${lin.net} m² ÷ 1.2 m sheet width`)], { size: '38x12', per: len, orderUnit: 'lengths' }));
          ctx.geo.intWallArea += lin.net;
        }
      }
      // Cladding: one line per cladding type; openings and gables go with the element's own cladding (or the biggest one).
      const extRows = rows.filter((r: any) => !r.internal && r.cladding && r.cladding !== 'None');
      const cladTypes = Array.from(new Set(extRows.map((r: any) => r.cladding))) as string[];
      const uniformClad = heights.length <= 1 && rows.filter((r: any) => !r.internal).every((r: any) => r.cladding === p.cladding);
      const cladDims = new Map<string, DimRow[]>();
      for (const ct of cladTypes) {
        const rs = extRows.filter((r: any) => r.cladding === ct);
        cladDims.set(ct, uniformClad ? [dim(1, [extL, H], 'external walls')] : rs.map((r: any) => dim(1, [r.length, r.H], r.name || 'wall')));
      }
      if (cladTypes.length && extL > 0) {
        const main = cladDims.has(p.cladding) ? p.cladding : cladTypes.reduce((a, b) => (line('x', 'linings', '', 'm²', cladDims.get(b)!).net > line('x', 'linings', '', 'm²', cladDims.get(a)!).net ? b : a));
        const md = cladDims.get(main)!;
        if (num(p.gableClad) > 0) md.push(dim(1, [num(p.gableClad)], 'gables / extra'));
        for (const o of ops.filter(o => o.loc !== 'internal')) md.push(dim(o.n, [o.w, o.h], o.label, true));
        for (const [ct, cd] of cladDims) {
          const area = line('x', 'linings', '', 'm²', cd).net;
          if (!(area > 0)) continue;
          ctx.geo.extWallArea += area;
          if (ct === 'Weatherboard' || ct === 'Shiplap (TGVJ)') out.push(line(ct === 'Weatherboard' ? 'clad.weatherboard' : 'clad.shiplap', 'linings', ct === 'Weatherboard' ? 'Weatherboard cladding' : 'Shiplap (TGVJ) cladding', 'm', cd.map(d => ({ ...d, q: r3(d.q / num(p.cladCover, 0.15)), d: [...d.d, r3(1 / num(p.cladCover, 0.15))] })), { size: `150x25 × ${len} m`, per: len, orderUnit: 'lengths' }));
          else out.push(line(`clad.${slug(ct)}`, 'linings', `External cladding ${ct}`, 'm²', cd, { size: ct.startsWith('Metal') ? '2.4 m sheet' : '2400 × 1200', per: ct.startsWith('Metal') ? 1.8 : c.sheetM2, orderUnit: 'sheets' }));
        }
      }
      if (p.skirting) out.push(timber('lin.skirting', 'linings', 'Skirting', '75x19', len, [dim(extFaces || 1, [extL], 'external walls, inside'), dim(intFaces, [intL], 'internal walls'), ...doors.map(o => dim(o.n * (o.loc === 'internal' ? intFaces : 1), [o.w], `${o.label} doorway`, true))]));
      if (p.cornice) out.push(timber('ceil.cornice', 'ceilings', 'Cornice / quad mould', '19 mm quad', len, [dim(extFaces || 1, [extL], 'external walls, inside'), dim(intFaces, [intL], 'internal walls')]));
      return out;
    },
  },
  /* ------------------------------------------------------ doors & windows */
  {
    id: 'openings', trade: 'joinery', label: 'Doors & windows', blurb: 'Door and window schedule: every row its own type, size, wall, frame, lock and security (security doors, grilles, bars, mesh), flyscreen and glazing. Also feeds the wall deductions.',
    fields: [
      { k: 'rows', l: 'Schedule', t: 'rows', hint: 'One row per door or window type. "More options" holds the frame, lock, security, flyscreen and glazing for that row.', cols: [
        { k: 'type', l: 'Type', t: 'sel', def: 'door', opts: ['door', 'window'] }, { k: 'label', l: 'Mark', t: 'text', def: 'D1' },
        { k: 'w', l: 'Width (m)', def: 0.82 }, { k: 'h', l: 'Height (m)', def: 2.04 }, { k: 'n', l: 'No.', def: 1 },
        { k: 'loc', l: 'Where', t: 'sel', def: 'external', opts: ['external', 'internal'] },
        { k: 'style', l: 'Style', t: 'sel', def: 'Solid core', opts: OPENING_STYLES },
        { k: 'wall', l: 'In wall', t: 'ref', ref: ['walls', 'blockwork'], def: '', hint: 'Blank = the wall picked above' },
        { k: 'frame', l: 'Frame', t: 'sel', def: 'Timber', opts: ['Timber', 'Steel', 'Aluminium (part of unit)', 'None'], more: true },
        { k: 'lock', l: 'Lock / handle', t: 'sel', def: 'Auto', opts: ['Auto', 'Deadlock', 'Lever set + deadbolt', 'Entrance set', 'Passage set', 'Privacy set', 'Padlock hasp & staple', 'None'], more: true, when: r => r.type !== 'window', hint: 'Auto: deadlock outside, passage set inside' },
        { k: 'security', l: 'Security', t: 'sel', def: 'Default', opts: ['Default', 'None', 'Security bars', 'Steel grille', 'Security mesh screen', 'Security door (steel grille)', 'Security screen door (mesh)'], more: true, hint: 'Default: windows follow "Security bars" below, doors have none' },
        { k: 'fly', l: 'Flyscreen', t: 'sel', def: 'Default', opts: ['Default', 'Yes', 'No'], more: true },
        { k: 'glass', l: 'Glazing', t: 'sel', def: 'Clear', opts: ['Clear', 'Obscure (frosted)', 'Tinted'], more: true, when: r => r.type === 'window' || /glass|sliding|bi-fold/i.test(String(r.style)) },
        { k: 'closer', l: 'Door closer', t: 'bool', def: false, more: true, when: r => r.type !== 'window' },
        { k: 'peep', l: 'Door viewer (peephole)', t: 'bool', def: false, more: true, when: r => r.type !== 'window' },
      ], def: [{ type: 'door', label: 'D1', w: 0.82, h: 2.04, n: 2, loc: 'external', style: 'Solid core' }, { type: 'door', label: 'D2', w: 0.82, h: 2.04, n: 3, loc: 'internal', style: 'Hollow core' }, { type: 'window', label: 'W1', w: 1.2, h: 0.9, n: 6, loc: 'external', style: 'Louvre' }] },
      { k: 'walls', l: 'Walls these openings are in', t: 'ref', ref: ['walls', 'blockwork'], def: '', hint: 'Blank = the first Walls element (or the first blockwork wall)' },
      { k: 'frameSize', l: 'Door & window frame', t: 'text', def: '150x38' }, { k: 'archSize', l: 'Architrave', t: 'text', def: '75x19' },
      { k: 'hinges', l: 'Hinge pairs per door', def: 1.5 }, { k: 'flyscreen', l: 'Flyscreen to windows', t: 'bool', def: true },
      { k: 'bars', l: 'Security bars to windows', t: 'bool', def: true }, { k: 'barSp', l: 'Bar spacing', u: 'm', def: 0.12 },
      { k: 'stops', l: 'Door stops (floor / wall buffers)', t: 'bool', def: true }, { k: 'sill', l: 'Sill & head flashing to outside windows', t: 'bool', def: true },
    ],
    upgrade: (p, all) => {
      // Before v6.1 the wall was a typed name; now it is picked from a list (stored by id).
      if (typeof p.walls === 'string' && p.walls.trim()) {
        const w = findRef(all, p.walls, ['walls', 'blockwork']);
        if (w) return { ...p, walls: w.id };
      }
      return p;
    },
    compute: (p, ctx) => {
      const c = ctx.c, ops = readOpenings(p), out: TOLine[] = [];
      const doors = ops.filter(o => o.type === 'door'), wins = ops.filter(o => o.type !== 'door');
      const sec = (o: Opening) => o.security === 'Default' ? (o.type === 'window' && p.bars ? 'Security bars' : 'None') : o.security;
      const fly = (o: Opening) => o.fly === 'Default' ? (o.type === 'window' && !!p.flyscreen) : o.fly === 'Yes';
      const timberFramed = (o: Opening) => o.frame === 'Timber';
      for (const o of doors) out.push(each(`door.${slug(o.style)}.${mm(o.w)}x${mm(o.h)}${o.glass && o.glass !== 'Clear' && /glass|sliding|bi-fold/i.test(o.style) ? `.${slug(o.glass)}` : ''}`, 'joinery', `Door ${o.style}${o.glass && o.glass !== 'Clear' && /glass|sliding|bi-fold/i.test(o.style) ? ` (${o.glass.toLowerCase()} glass)` : ''}`, o.n, `${o.label} ${o.loc}`, `${mm(o.h)} × ${mm(o.w)} mm`));
      if (doors.length) {
        const tf = doors.filter(timberFramed);
        if (tf.length) {
          out.push(timber(`door.frame.${slug(p.frameSize)}`, 'joinery', 'Door frames (jambs & head)', p.frameSize, c.timberLen, tf.map(o => dim(o.n, [r3(2 * o.h + o.w)], `${o.label}`))));
          out.push(timber('door.stops', 'joinery', 'Door stops', '38x12', c.timberLen, tf.map(o => dim(o.n, [r3(2 * o.h + o.w)], `${o.label}`))));
        }
        for (const o of doors.filter(o => o.frame === 'Steel')) out.push(each(`door.steelframe.${mm(o.w)}x${mm(o.h)}`, 'joinery', 'Steel door frame', o.n, o.label, `${mm(o.h)} × ${mm(o.w)} mm`));
        const archDoors = doors.filter(o => o.frame !== 'None');
        if (archDoors.length) out.push(timber(`door.arch.${slug(p.archSize)}`, 'joinery', 'Architraves', p.archSize, c.timberLen, archDoors.map(o => dim(o.n * (o.loc === 'internal' ? 2 : 1), [r3(2 * o.h + o.w)], `${o.label} ${o.loc === 'internal' ? 'both faces' : 'inside face'}`))));
        const hinged = doors.filter(o => !/sliding/i.test(o.style)), nh = hinged.reduce((s, o) => s + o.n, 0), n = doors.reduce((s, o) => s + o.n, 0);
        if (nh) out.push(line('door.hinges', 'joinery', 'Butt hinges 100 mm', 'pairs', [dim(nh, [num(p.hinges, 1.5)], `${nh} hinged doors`)], { noWaste: true, orderUnit: 'pairs', per: 1 }));
        const slides = doors.filter(o => /sliding/i.test(o.style));
        for (const o of slides) out.push(each(`door.slidetrack.${mm(o.w)}`, 'joinery', 'Sliding door track & rollers', o.n, o.label, `${mm(2 * o.w)} mm track`));
        // Locks: Auto keeps the old rule (deadlock outside, passage set inside)
        const lockOf = (o: Opening) => o.lock === 'Auto' ? (o.loc === 'internal' ? 'Passage set' : 'Deadlock') : o.lock;
        const LOCK_KEYS: Record<string, [string, string]> = {
          'Deadlock': ['door.deadlock', 'Deadlock (external doors)'], 'Passage set': ['door.passage', 'Passage set (internal doors)'],
          'Lever set + deadbolt': ['door.lock.lever-deadbolt', 'Lever set with deadbolt'], 'Entrance set': ['door.lock.entrance', 'Entrance lockset (keyed)'],
          'Privacy set': ['door.lock.privacy', 'Privacy set (bathroom / bedroom)'], 'Padlock hasp & staple': ['door.lock.hasp', 'Padlock hasp & staple with padlock'],
        };
        const byLock = new Map<string, Opening[]>();
        for (const o of doors) { const l = lockOf(o); if (l !== 'None' && LOCK_KEYS[l]) byLock.set(l, [...(byLock.get(l) || []), o]); }
        for (const [l, os] of byLock) { const q = os.reduce((s, o) => s + o.n, 0); out.push(each(LOCK_KEYS[l][0], 'joinery', LOCK_KEYS[l][1], q, os.map(o => `${o.label} × ${o.n}`).join(', '))); }
        out.push(each('door.handle', 'joinery', 'Door handle / pull', n, `${n} doors`));
        const closers = doors.filter(o => o.closer).reduce((s, o) => s + o.n, 0);
        if (closers) out.push(each('door.closer', 'joinery', 'Door closer', closers, 'doors with a closer'));
        const peeps = doors.filter(o => o.peep).reduce((s, o) => s + o.n, 0);
        if (peeps) out.push(each('door.peephole', 'joinery', 'Door viewer (peephole)', peeps, 'doors with a viewer'));
        if (p.stops && nh) out.push(each('door.doorstop', 'joinery', 'Door stop (floor / wall buffer)', nh, `${nh} hinged doors`));
        for (const o of doors) ctx.geo.doorArea += o.n * 2 * o.w * o.h;
      }
      for (const o of wins) {
        const g = o.glass && o.glass !== 'Clear' ? ` ${o.glass.toLowerCase()}` : '';
        if (o.style === 'Louvre') {
          const cols = ceilN(o.w / 0.62), blades = Math.max(2, Math.round(o.h / 0.1125));
          out.push(line(`win.louvreframe.${blades}`, 'joinery', `Louvre frames ${blades}-blade`, 'pairs', [dim(o.n, [cols], `${o.label}: ${cols} bays`)], { noWaste: true, orderUnit: 'pairs', per: 1 }));
          out.push(line(`win.blades${g ? `.${slug(g)}` : ''}`, 'joinery', `Louvre glass blades 610 mm${g}`, 'no', [dim(o.n * cols, [blades], `${o.label}: ${blades} blades per bay`)], { size: '610 × 150 × 5 mm' }));
        } else out.push(each(`win.${slug(o.style)}.${mm(o.w)}x${mm(o.h)}${g ? `.${slug(g)}` : ''}`, 'joinery', `Window ${o.style}${g ? ` (${g.trim()} glass)` : ''}`, o.n, `${o.label}`, `${mm(o.h)} × ${mm(o.w)} mm`));
      }
      if (wins.length) {
        const tf = wins.filter(timberFramed);
        if (tf.length) out.push(timber(`win.frame.${slug(p.frameSize)}`, 'joinery', 'Window frames & sills', p.frameSize, c.timberLen, tf.map(o => dim(o.n, [r3(2 * (o.w + o.h))], `${o.label}`))));
        for (const o of wins.filter(o => o.frame === 'Steel')) out.push(each(`win.steelframe.${mm(o.w)}x${mm(o.h)}`, 'joinery', 'Steel window frame', o.n, o.label, `${mm(o.h)} × ${mm(o.w)} mm`));
        if (p.sill) { const ext = wins.filter(o => o.loc !== 'internal'); if (ext.length) out.push(line('win.flashing', 'joinery', 'Sill & head flashing', 'm', ext.map(o => dim(o.n * 2, [r3(o.w + 0.1)], `${o.label}: sill + head`)), { size: '2.4 m piece', per: 2.4, orderUnit: 'lengths' })); }
      }
      const flyOps = ops.filter(fly);
      if (flyOps.length) out.push(line('win.flyscreen', 'joinery', 'Flyscreen mesh 1220 mm wide', 'm²', flyOps.map(o => dim(o.n, [o.w, o.h], o.label)), { size: '1220 mm × 30 m roll', per: 1.22, orderUnit: 'm' }));
      const barOps = ops.filter(o => sec(o) === 'Security bars');
      if (barOps.length) out.push(line('win.bars', 'joinery', 'Security bars 16 mm round', 'm', barOps.map(o => { const nb = Math.max(1, ceilN(o.w / num(p.barSp, 0.12)) - 1); return dim(o.n * nb, [o.h], `${o.label}: ${nb} bars`); }), { size: `16 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
      for (const o of ops.filter(o => sec(o) === 'Steel grille')) out.push(each(`sec.grille.${mm(o.w)}x${mm(o.h)}`, 'joinery', 'Steel security grille (fixed, painted)', o.n, o.label, `${mm(o.h)} × ${mm(o.w)} mm`));
      const meshOps = ops.filter(o => sec(o) === 'Security mesh screen');
      if (meshOps.length) out.push(line('sec.mesh', 'joinery', 'Security mesh screen (stainless, framed)', 'm²', meshOps.map(o => dim(o.n, [o.w, o.h], o.label)), { noWaste: true }));
      for (const o of ops.filter(o => /^Security (door|screen door)/.test(sec(o)))) {
        const mesh = sec(o).includes('mesh');
        out.push(each(`sec.door.${mesh ? 'mesh' : 'grille'}.${mm(o.w)}x${mm(o.h)}`, 'joinery', mesh ? 'Security screen door (mesh) with lock' : 'Steel grille security door with lock', o.n, o.label, `${mm(o.h)} × ${mm(o.w)} mm`));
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
      { k: 'attached', l: 'High side fixed to a wall (apron flashing)', t: 'bool', def: false },
      { k: 'valleys', l: 'Valleys where it meets another roof', def: 0, hint: 'Each valley length is worked out from this span and pitch (same pitch roofs)' },
      { k: 'valley', l: 'Extra valley length (typed)', u: 'm', def: 0 },
      { k: 'gutterParts', l: 'Gutter stop ends, corners, joiners & outlets', t: 'bool', def: true },
      { k: 'dpParts', l: 'Downpipe bends & clips', t: 'bool', def: true },
      { k: 'ceiling', l: 'Ceiling under this roof', t: 'sel', def: 'Flat ceiling', opts: ['Flat ceiling', 'Raked ceiling', 'None (rooms set their own)'] },
      { k: 'ceilSheet', l: 'Ceiling lining', t: 'sel', def: 'Plywood 4 mm', opts: ['Plywood 4 mm', 'Plywood 7 mm', 'Fibre cement 4.5 mm', 'Plasterboard 10 mm'] }, { k: 'batten', l: 'Ceiling batten size', t: 'text', def: '50x50' },
      { k: 'soffit', l: 'Line the eaves (soffit)', t: 'bool', def: true },
    ],
    compute: (p, ctx, el) => roofLines(p, ctx, el),
  },
  /* ------------------------------------------------------------------ stairs */
  {
    id: 'stairs', trade: 'carpentry', label: 'Stairs', blurb: 'Timber or concrete stairs (Auto follows the foundation): risers worked out from the total rise, landings between flights, stringers, treads, handrails and balustrade',
    fields: [
      { k: 'material', l: 'Stairs in', t: 'sel', def: 'Auto (follow foundation)', opts: ['Auto (follow foundation)', 'Timber', 'Concrete'], hint: 'Auto: concrete when the take-off has a slab and no stumps, else timber' },
      { k: 'n', l: 'How many identical stairs', def: 1, hint: 'e.g. 2 for a front and a back stair that are the same' },
      { k: 'rise', l: 'Total rise (ground to floor)', u: 'm', def: 1.2 }, { k: 'W', l: 'Stair width', u: 'm', def: 1.0 },
      { k: 'flights', l: 'Flights (landings = flights − 1)', def: 1, hint: 'The rise is shared evenly between the flights' },
      { k: 'landL', l: 'Landing length (in the walking direction)', u: 'm', def: 1.0, when: p => num(p.flights, 1) > 1 },
      { k: 'landW', l: 'Landing width (0 = stair width)', u: 'm', def: 0, when: p => num(p.flights, 1) > 1 },
      { k: 'maxRiser', l: 'Max riser', u: 'm', def: 0.18 }, { k: 'going', l: 'Going (tread depth)', u: 'm', def: 0.25 },
      { k: 'closed', l: 'Closed risers', t: 'bool', def: false }, { k: 'rails', l: 'Handrail sides', def: 2 }, { k: 'balusters', l: 'Balusters', t: 'bool', def: true },
      { k: 'stringer', l: 'Stringer size', t: 'text', def: '250x50' }, { k: 'tread', l: 'Tread size', t: 'text', def: '250x38' }, { k: 'rail', l: 'Handrail size', t: 'text', def: '75x50' },
      { k: 'treadFinish', l: 'Concrete tread finish', t: 'sel', def: 'None (off-form)', opts: ['None (off-form)', 'Tiles'] },
      MIX_FIELD('member'),
    ],
    compute: (p, ctx, el) => {
      const c = ctx.c, f = num(p.n, 1), rise = num(p.rise), W = num(p.W), F = Math.max(1, Math.round(num(p.flights, 1))), going = num(p.going, 0.25);
      const auto = !p.material || String(p.material).startsWith('Auto');
      const slabJob = ctx.elements.some(e => e.kind === 'slab') && !ctx.elements.some(e => e.kind === 'stumps');
      const material = auto ? (slabJob ? 'Concrete' : 'Timber') : p.material;
      const riseF = rise / F, risers = Math.max(1, ceilN(riseF / num(p.maxRiser, 0.18))), treads = risers - 1;
      const run = treads * going, slope = Math.hypot(riseF, run);
      const landings = F - 1, LL = num(p.landL, 1), LW = num(p.landW) > 0 ? num(p.landW) : W;
      const note = `${F > 1 ? `${F} flights × ` : ''}${risers} risers of ${mm(riseF / risers)} mm, ${treads} treads${auto ? ` (${material.toLowerCase()}: follows the foundation)` : ''}`;
      const nf = f * F; // flights in total
      const out: TOLine[] = [];
      const railLen = r3(slope + 0.3), landRail = landings > 0 && num(p.rails) > 0 ? f * landings * 2 * LL : 0;
      if (material === 'Concrete') {
        const vol = nf * W * (treads * going * (riseF / risers) / 2 + 0.15 * slope);
        out.push(line('form.stairs', 'concrete', 'Formwork to stairs', 'm²', [dim(nf, [W, r3(slope)], 'soffit'), dim(nf * risers, [W, r3(riseF / risers)], 'riser faces'), dim(nf * 2, [r3(slope), 0.3], 'sides')], { size: '17 mm formply', per: c.formplyM2, orderUnit: 'sheets' }));
        out.push(...rebar(ctx, nf, slope, Math.max(2, ceilN(W / 0.2)), 12, `${el.name} (${note})`));
        out.push(...concrete(ctx, 'member', vol, `${el.name}: ${note}`, p.mix));
        if (landings > 0) {
          const lv = f * landings * LL * LW * 0.15;
          out.push(line('form.stairs', 'concrete', 'Formwork to stairs', 'm²', [dim(f * landings, [LL, LW], 'landing soffit'), dim(f * landings * 2, [r3(LL + LW), 0.15], 'landing edges')], { size: '17 mm formply', per: c.formplyM2, orderUnit: 'sheets' }));
          out.push(line('reo.mesh', 'concrete', 'Reinforcing mesh F62', 'm²', [dim(f * landings, [LL, LW], `${el.name} landings`)], { size: 'sheet', per: c.meshSheetM2, orderUnit: 'sheets' }));
          out.push(...concrete(ctx, 'member', lv, `${el.name}: ${f * landings} landing(s) ${LL} × ${LW} × 0.15`, p.mix));
        }
        if (num(p.rails) > 0) {
          out.push(line('stair.rail.steel', 'steel', 'Steel handrail (galvanised pipe)', 'm', [dim(nf * num(p.rails), [railLen], 'handrails'), ...(landRail ? [dim(1, [r3(landRail)], 'landings, both sides')] : [])], { size: `32 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
          if (p.balusters) {
            const nb = ceilN(slope / 0.12), nl = ceilN(landRail / 0.12);
            out.push(line('stair.baluster.steel', 'steel', 'Steel balusters (20 mm square)', 'm', [dim(nf * num(p.rails) * nb, [0.9], `${nb} per side @ 120 mm`), ...(nl ? [dim(nl, [0.9], 'landings')] : [])], { size: `20 mm SHS × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
          }
        }
        if (p.treadFinish === 'Tiles') {
          const td = [dim(nf * treads, [W, going], 'treads'), dim(nf * risers, [W, r3(riseF / risers)], 'risers'), ...(landings ? [dim(f * landings, [LL, LW], 'landings')] : [])];
          out.push(line('fin.tiles', 'floorfin', 'Ceramic tiles', 'm²', td, { size: `300 × 300 (${c.tileCartonM2} m²/carton)`, per: c.tileCartonM2, orderUnit: 'cartons' }));
          out.push(line('fin.adhesive', 'floorfin', 'Tile adhesive 20 kg', 'm²', td, { per: c.adhesiveBagM2, orderUnit: 'bags' }));
          out.push(line('fin.grout', 'floorfin', 'Tile grout', 'm²', td, { size: '5 kg bag (≈ 15 m²)', per: 15, orderUnit: 'bags' }));
          out.push(line('fin.stairnosing', 'floorfin', 'Stair nosing (anti-slip)', 'm', [dim(nf * treads, [W], 'treads')], { size: '2.4 m length', per: 2.4, orderUnit: 'lengths' }));
        }
        return out;
      }
      const nStr = W > 1.2 ? 3 : 2;
      out.push(timber(`stair.stringer.${slug(p.stringer)}`, 'carpentry', 'Stair stringers', p.stringer, c.longLen, [dim(nf * nStr, [railLen], note)], true));
      out.push(timber(`stair.tread.${slug(p.tread)}`, 'carpentry', 'Stair treads', p.tread, c.timberLen, [dim(nf * treads, [W], note)]));
      if (p.closed) out.push(timber('stair.riser', 'carpentry', 'Stair risers (closed)', '200x25', c.timberLen, [dim(nf * risers, [W], note)]));
      if (num(p.rails) > 0) {
        out.push(timber(`stair.rail.${slug(p.rail)}`, 'carpentry', 'Handrails', p.rail, c.longLen, [dim(nf * num(p.rails), [railLen], 'handrails'), ...(landRail ? [dim(1, [r3(landRail)], 'landings, both sides')] : [])], true));
        if (p.balusters) {
          const nb = ceilN(slope / 0.12), nl = ceilN(landRail / 0.12);
          out.push(timber('stair.baluster', 'carpentry', 'Balusters', '50x50', c.timberLen, [dim(nf * num(p.rails) * nb, [0.9], `${nb} per side @ 120 mm`), ...(nl ? [dim(nl, [0.9], 'landings @ 120 mm')] : [])]));
        }
      }
      out.push(each('stair.bolts', 'carpentry', 'Stair bolts / tread brackets', nf * treads * 2, note, 'M12 galvanised'));
      if (landings > 0) {
        // Timber landing: 4 posts on pads, 2 bearers, joists @ 450, decking
        const nl = f * landings, nj = ceilN(LL / 0.45) + 1;
        const posts: DimRow[] = []; for (let k = 1; k <= landings; k++) posts.push(dim(f * 4, [r3(rise * k / F + 0.6)], `landing ${k} posts (${r3(rise * k / F)} m high + 0.6 m in ground)`));
        out.push(timber('stair.landpost.100x100', 'carpentry', 'Landing posts', '100x100', c.timberLen, posts, true));
        out.push(timber('frm.bearer.150x75', 'carpentry', 'Floor bearers', '150x75', c.longLen, [dim(nl * 2, [LL], `${el.name}: landing bearers`)]));
        out.push(timber('frm.joist.150x50', 'carpentry', 'Floor joists', '150x50', c.longLen, [dim(nl * nj, [LW], `${el.name}: landing joists @ 450`)]));
        out.push(line('deck.board.100x25', 'carpentry', 'Decking boards', 'm', [dim(nl, [LL, LW, r3(1 / 0.105)], `${el.name}: landing area ÷ cover`)], { size: `100x25 × ${c.timberLen} m`, per: c.timberLen, orderUnit: 'lengths' }));
        const pv = nl * 4 * 0.4 * 0.4 * 0.5;
        out.push(...excavation(ctx, nl * 4, 0.4, 0.4, 0.5, `${el.name} landing posts`, pv));
        out.push(...concrete(ctx, 'pad', pv, `${el.name}: ${nl * 4} landing post pads 0.4 × 0.4 × 0.5`));
        out.push(each('stump.bolts', 'steel', 'Bolts, nuts & washers (galvanised)', nl * 4 * 2, `${el.name}: landing posts × 2`, 'M16 × 200'));
      }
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
      { k: 'balType', l: 'Balustrade', t: 'sel', def: 'Timber balusters', opts: ['Timber balusters', 'Steel pipe rails', 'Steel balusters'], when: p => num(p.balLen) > 0 },
      { k: 'anchors', l: 'Framing anchors (joist to bearer)', t: 'bool', def: true },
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
        const bl = num(p.balLen), bt = String(p.balType || 'Timber balusters');
        if (bt === 'Steel pipe rails') {
          out.push(line('deck.rail.steel', 'steel', 'Steel pipe rails (3 rows)', 'm', [dim(3, [bl], `${el.name}: top, middle & bottom`)], { size: `32 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
          out.push(line('deck.balpost.steel', 'steel', 'Steel balustrade posts', 'm', [dim(ceilN(bl / 1.5) + 1, [1.0], `${el.name}: @ 1.5 m`)], { size: `50 mm × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
        } else {
          out.push(timber('deck.rail', 'carpentry', 'Balustrade rails (top & bottom)', '75x50', c.timberLen, [dim(2, [bl], 'rails')]));
          if (bt === 'Steel balusters') out.push(line('stair.baluster.steel', 'steel', 'Steel balusters (20 mm square)', 'm', [dim(ceilN(bl / 0.12), [0.9], `${el.name}: @ 120 mm`)], { size: `20 mm SHS × ${c.barLen} m`, per: c.barLen, orderUnit: 'lengths' }));
          else out.push(timber('stair.baluster', 'carpentry', 'Balusters', '50x50', c.timberLen, [dim(ceilN(bl / 0.12), [0.9], '@ 120 mm')]));
        }
      }
      if (p.anchors) out.push(each('frm.anchor', 'carpentry', 'Framing anchors / triple grips', nj * rows, `${el.name}: ${nj} joists × ${rows} bearers`, 'galvanised'));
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
  /* ------------------------------------------- services, joinery and septic (v6.1) */
  cabinets, plumbing, septic, electrical, sketchupKind,
  /* ---------------------------------------------------------------- painting */
  /* ---------------------------------------------------- ceilings per room (v6.2) */
  {
    id: 'ceilings', trade: 'ceilings', label: 'Ceilings (per room)', blurb: 'Each room its own ceiling: flat or raked (follows the roof slope, for exposed rafters), lining sheets, battens at your spacing and cornice. Use it when the roof section is set to "None (rooms set their own)".',
    fields: [
      { k: 'rows', l: 'Rooms', t: 'rows', hint: 'More options: perimeter (0 = worked out from L and W) and cornice.', cols: [
        { k: 'name', l: 'Room', t: 'text', def: 'Room' }, { k: 'L', l: 'L (m)', def: 3 }, { k: 'W', l: 'W (m)', def: 3 },
        { k: 'type', l: 'Ceiling', t: 'sel', def: 'Flat', opts: ['Flat', 'Raked'], tip: 'Flat, or Raked to follow the roof slope (exposed rafters). Raked ceilings are measured on the slope.' },
        { k: 'pitch', l: 'Rake (°)', def: 15, when: r => r.type === 'Raked', tip: 'Slope of a raked ceiling in degrees (usually the roof pitch).' },
        { k: 'perim', l: 'Perimeter (m, 0 = auto)', def: 0, more: true, tip: 'Room perimeter for the cornice, in metres. 0 = 2 × (L + W).' },
        { k: 'cornice', l: 'Cornice', t: 'bool', def: true, more: true, tip: 'Tick to count cornice / quad around this room.' },
      ], def: [{ name: 'Living', L: 4, W: 4, type: 'Flat', pitch: 15, perim: 0, cornice: true }] },
      { k: 'sheet', l: 'Ceiling lining', t: 'sel', def: 'Plywood 4 mm', opts: ['Plywood 4 mm', 'Plywood 7 mm', 'Fibre cement 4.5 mm', 'Plasterboard 10 mm', 'None'], tip: 'Sheet lining fixed to the battens.' },
      { k: 'batten', l: 'Batten size', t: 'text', def: '70x35', tip: 'Ceiling batten size, written as you would order it (e.g. 70x35).' },
      { k: 'battenSp', l: 'Batten spacing', u: 'm', def: 0.45, tip: 'Centre-to-centre gap in metres between ceiling battens (0.45 = 450 mm).' },
    ],
    compute: (p, ctx) => {
      const c = ctx.c, out: TOLine[] = [];
      const rows = (p.rows || []).map((r: any) => ({ ...r, L: num(r.L), W: num(r.W), raked: r.type === 'Raked', pitch: num(r.pitch, 15) })).filter((r: any) => r.L > 0 && r.W > 0);
      if (!rows.length) return out;
      const across = (r: any) => r3(r.raked ? r.W / Math.cos(rad(Math.min(60, r.pitch))) : r.W);
      const sheet = p.sheet || 'Plywood 4 mm';
      if (sheet !== 'None') out.push(line(`ceil.${slug(sheet)}`, 'ceilings', `Ceiling lining ${sheet}`, 'm²', rows.map((r: any) => dim(1, [r.L, across(r)], `${r.name || 'room'}${r.raked ? ` (raked ${r.pitch}°)` : ''}`)), { size: '2400 × 1200', per: c.sheetM2, orderUnit: 'sheets' }));
      const sp = num(p.battenSp, c.battenSpacing) || c.battenSpacing, bat = p.batten || '70x35';
      out.push(timber(`ceil.batten.${slug(bat)}`, 'ceilings', 'Ceiling battens', bat, c.timberLen, rows.map((r: any) => { const n = ceilN(across(r) / sp) + 1; return dim(n, [r.L], `${r.name || 'room'}: ${n} rows @ ${sp} m`); })));
      const corn = rows.filter((r: any) => r.cornice !== false);
      if (corn.length) out.push(timber('ceil.cornice', 'ceilings', 'Cornice / quad mould', '19 mm quad', c.timberLen, corn.map((r: any) => dim(1, [num(r.perim) > 0 ? num(r.perim) : r3(2 * (r.L + r.W))], r.name || 'room'))));
      for (const r of rows) ctx.geo.ceilingArea += r.L * across(r);
      return out;
    },
  },
  {
    id: 'painting', trade: 'painting', label: 'Painting', late: true, single: true, blurb: 'Works out paint from the walls, cladding, ceilings, doors and trims already in this take-off',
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
      { k: 'trade', l: 'Trade', t: 'sel', def: 'carpentry', opts: ['prelims', 'site', 'excav', 'concrete', 'masonry', 'steel', 'carpentry', 'roofing', 'joinery', 'cabinets', 'linings', 'ceilings', 'floorfin', 'plumbing', 'drainage', 'electrical', 'painting', 'external', 'cleanup'] },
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

applyTips(KINDS); // hover help for every field (tips.ts)
export const kindById = (id: string) => KINDS.find(k => k.id === id);

/** v6.1 stumps: standard stock lengths a whole stump is cut from (auto stock length). */
const STUMP_STOCK = [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0, 3.3, 3.6, 4.2, 4.8, 5.4, 6.0];
/** One stump group: grid (rows across the width, stumps along the length) or a typed count. */
export const stumpStock = (g: Record<string, any>) => {
  const H = num(g.H, 2), H2 = num(g.H2) > 0 && g.layout !== 'Count' ? num(g.H2) : H;
  return num(g.len) > 0 ? num(g.len) : (STUMP_STOCK.find(x => x >= Math.max(H, H2) - 1e-9) ?? 6);
};
export function stumpGroup(g: Record<string, any>, ctx: Ctx, elName: string, mix?: string, lenInKey = false): TOLine[] {
  const name = `${elName}: ${g.name || 'group'}`;
  const grid = g.layout !== 'Count';
  const H = num(g.H, 2), H2 = num(g.H2) > 0 ? num(g.H2) : H;
  const dims: DimRow[] = [];
  let n = 0;
  if (grid) {
    const rows = ceilN(num(g.W) / num(g.rowSp, 1.8)) + 1, per = ceilN(num(g.L) / num(g.sp, 1.8)) + 1;
    if (num(g.L) <= 0 || num(g.W) < 0) return [];
    n = rows * per;
    if (H2 === H) dims.push(dim(n, [H], `${name}: ${rows} rows × ${per} stumps`));
    else for (let i = 0; i < rows; i++) {
      const h = r3(H + (H2 - H) * (rows === 1 ? 0 : i / (rows - 1)));
      dims.push(dim(per, [h], `${name}: row ${i + 1} of ${rows} (sloping site)`));
    }
  } else {
    n = Math.max(0, Math.round(num(g.n)));
    if (n) dims.push(dim(n, [H], `${name}: ${n} stumps`));
  }
  if (!n) return [];
  const len = stumpStock(g);
  const size = String(g.size || 'HWD 125x125'), mat = String(g.material || 'Timber');
  const padL = num(g.padL, 0.45), padW = num(g.padW, 0.45), padD = num(g.padD, 0.6), vol = n * padL * padW * padD;
  const out: TOLine[] = [];
  if (mat === 'Precast concrete') {
    for (const d of dims) out.push(each(`stump.precast.${slug(size)}.${mm(d.d[0])}`, 'steel', 'Precast concrete stumps', d.t, d.note || name, `${size} × ${d.d[0]} m`));
  } else {
    const key = `${mat === 'Steel' ? 'stump.steel.' : 'stump.'}${slug(size)}${lenInKey ? `.${len}` : ''}`;
    out.push(timber(key, 'steel', mat === 'Steel' ? 'Steel stumps / posts' : 'Stumps', size, len, dims, true));
    if (mat === 'Steel') out.push(each('stump.baseplate', 'steel', 'Steel stump base plates & cleats', n, `${name}: ${n} stumps`, 'galvanised'));
  }
  if (vol > 0) {
    out.push(...excavation(ctx, n, padL, padW, padD, name, vol));
    out.push(...concrete(ctx, 'pad', vol, `${name}: ${n} pads ${padL} × ${padW} × ${padD}`, mix));
  }
  if (num(g.bolts) > 0) out.push(each('stump.bolts', 'steel', 'Bolts, nuts & washers (galvanised)', n * num(g.bolts), `${name}: ${n} × ${num(g.bolts)}`, 'M16 × 200'));
  if (g.antcaps) out.push(each('stump.antcap', 'steel', 'Ant caps', n, `${name}: ${n} stumps`, 'galvanised'));
  if (g.brace && grid) {
    // Cross bracing to the outside rows: one diagonal pair per bay along each long side and end.
    const rows = ceilN(num(g.W) / num(g.rowSp, 1.8)) + 1, per = ceilN(num(g.L) / num(g.sp, 1.8)) + 1;
    const bays = 2 * (per - 1) + 2 * (rows - 1), d = r3(Math.hypot(num(g.sp, 1.8), Math.max(0.5, (H + H2) / 2 - 0.6)));
    out.push(timber('stump.brace.100x50', 'steel', 'Sub-floor bracing', '100x50', ctx.c.timberLen, [dim(bays, [d], `${name}: ${bays} braces around the outside`)], true));
    out.push(each('stump.bolts', 'steel', 'Bolts, nuts & washers (galvanised)', bays * 2, `${name}: 2 per brace`, 'M16 × 200'));
  }
  return out;
}

/** v6.1: a slab's edge length (typed perimeter for L-shapes, else 2 × (L + W)). */
export const slabPerimeter = (p: Record<string, any>) => num(p.perim) > 0 ? num(p.perim) : 2 * (num(p.L) + num(p.W));

/* ------------------------------------------------------------ openings links */
export interface Opening {
  type: string; label: string; w: number; h: number; n: number; loc: string; style: string;
  wall: string; frame: string; lock: string; security: string; fly: string; glass: string; closer: boolean; peep: boolean;
}
function readOpenings(p: Record<string, any>): Opening[] {
  return (p.rows || []).map((r: any) => ({
    type: r.type === 'window' ? 'window' : 'door', label: r.label || (r.type === 'window' ? 'W' : 'D'), w: num(r.w), h: num(r.h), n: num(r.n, 1), loc: r.loc === 'internal' ? 'internal' : 'external', style: r.style || '',
    wall: String(r.wall || ''), frame: r.frame || 'Timber', lock: r.lock || 'Auto', security: r.security || 'Default', fly: r.fly || 'Default', glass: r.glass || 'Clear', closer: !!r.closer, peep: !!r.peep,
  })).filter((o: Opening) => o.n > 0 && o.w > 0 && o.h > 0);
}
/** v6.1: the wall element an opening row sits in (its own pick, else the schedule's, else the first Walls / blockwork). */
export function wallOf(all: TOElement[], schedule: Record<string, any>, rowWall: string): TOElement | undefined {
  return findRef(all, rowWall, ['walls', 'blockwork']) || findRef(all, schedule.walls, ['walls', 'blockwork'])
    || all.find(e => e.kind === 'walls') || all.find(e => e.kind === 'blockwork');
}
/** Openings that sit in a given Walls or blockwork element. */
export function openingsFor(ctx: Ctx, wall: TOElement): Opening[] {
  return ctx.elements.filter(e => e.kind === 'openings')
    .flatMap(e => readOpenings(e.params).filter(o => wallOf(ctx.elements, e.params, o.wall)?.id === wall.id));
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
  {
    // v6.1: valley length from the geometry: plan run = half the span (with eaves), rise = run × tan(pitch)
    const nv = Math.max(0, Math.round(num(p.valleys))), vRun = Wp / 2, vLen = Math.sqrt(2 * vRun * vRun + (vRun * tan) ** 2);
    const vd = [...(nv ? [dim(nv, [r3(vLen)], `${name}: √(2 × ${r3(vRun)}² + ${r3(vRun * tan)}²) per valley`)] : []), ...(num(p.valley) > 0 ? [dim(1, [num(p.valley)], `${name} typed`)] : [])];
    if (vd.length) {
      out.push(line('roof.valley', 'roofing', 'Valley gutter / flashing', 'm', vd, { size: '2.4 m piece', per: c.mouldLen, orderUnit: 'lengths' }));
      if (nv) out.push(timber(`roof.valleyrafter.${slug(rafter)}`, 'carpentry', 'Valley rafters / boards', rafter, c.longLen, [dim(nv, [r3(vLen)], `${name}: ${nv} valley(s)`)], true));
    }
  }
  if (p.gutter) {
    const gl = single ? Lp : fascia;
    out.push(line('roof.gutter', 'roofing', 'Gutter', 'm', [dim(1, [r3(gl)], name)], { size: `${c.gutterLen} m length`, per: c.gutterLen, orderUnit: 'lengths' }));
    out.push(each('roof.gutterbracket', 'roofing', 'Gutter brackets', ceilN(gl / 0.9) + 1, `${name} @ 900 mm`));
    if (num(p.dp) > 0) out.push(line('roof.downpipe', 'roofing', 'Downpipe 80 mm', 'm', [dim(num(p.dp), [num(p.dpLen, 3)], name)], { size: `80 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
    if (p.gutterParts) {
      // Runs: one along each eave for gables and single-pitch roofs (2 stop ends each); hips run all round (4 corners, no stop ends).
      const runs = hipped ? 1 : single ? 1 : 2, stops = hipped ? 0 : 2 * runs, corners = hipped ? 4 : 0;
      const joiners = Math.max(0, ceilN(gl / c.gutterLen) - runs);
      if (stops) out.push(each('roof.gutterstop', 'roofing', 'Gutter stop ends', stops, `${name}: ${runs} run(s) × 2`));
      if (corners) out.push(each('roof.guttercorner', 'roofing', 'Gutter corners (external)', corners, `${name}: hip roof, 4 corners`));
      if (joiners) out.push(each('roof.gutterjoiner', 'roofing', 'Gutter joiners', joiners, `${name}: ${r3(gl)} m in ${c.gutterLen} m lengths`));
      if (num(p.dp) > 0) out.push(each('roof.gutteroutlet', 'roofing', 'Gutter outlets (pop) 80 mm', num(p.dp), `${name}: 1 per downpipe`));
    }
    if (p.dpParts && num(p.dp) > 0) {
      out.push(each('roof.dpbend', 'roofing', 'Downpipe bends 80 mm', num(p.dp) * 3, `${name}: offset (2) + shoe (1) per downpipe`));
      const clips = Math.max(2, ceilN(num(p.dpLen, 3) / 1.2) + 1);
      out.push(each('roof.dpclip', 'roofing', 'Downpipe clips / brackets', num(p.dp) * clips, `${name}: ${clips} per downpipe (1.2 m apart)`));
    }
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
