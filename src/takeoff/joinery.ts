/**
 * v6.1 Joinery (test note 29): kitchen units, benchtops, wardrobes, vanities, linen and shelving.
 * Each row is a run of identical units with its own type, size, board, doors, drawers, benchtop and
 * fittings. Board area is worked out part by part and rounded up to whole sheets (with the joinery waste %).
 */
import { TOLine } from './model';
import { Kind, ceilN, dim, line, num, r3, slug } from './lib';

/** Type: [default height, default depth, has top panel, has benchtop, sits on legs/kick, door width]. */
const TYPES: Record<string, [number, number, boolean, boolean, boolean, number]> = {
  'Kitchen base unit': [0.72, 0.58, false, true, true, 0.45],
  'Kitchen wall unit': [0.7, 0.32, true, false, false, 0.45],
  'Kitchen tall unit (pantry)': [2.1, 0.58, true, false, true, 0.45],
  'Vanity unit': [0.72, 0.45, false, true, true, 0.45],
  'Wardrobe': [2.1, 0.6, true, false, true, 0.6],
  'Linen / broom cupboard': [2.1, 0.45, true, false, true, 0.45],
  'Open shelving': [1.8, 0.3, true, false, false, 0],
};
const BOARDS = ['Melamine board 16 mm', 'Plywood 18 mm', 'MDF 16 mm', 'Particle board 16 mm'];

export const cabinets: Kind = {
  id: 'cabinets', trade: 'cabinets', label: 'Joinery: kitchen, wardrobes & vanities', blurb: 'Kitchen base, wall and tall units, benchtops with sink and tap cut-outs, wardrobes, vanities, linen and shelving, with board sheets, edging, hinges, handles, runners and rails',
  fields: [
    { k: 'rows', l: 'Units', t: 'rows', hint: 'One row per run of units (e.g. 3.0 m of kitchen base units). 0 in height, depth, doors or shelves uses the normal size for that type. More options: board, doors, benchtop, fittings.', cols: [
      { k: 'room', l: 'Room', t: 'text', def: 'Kitchen' },
      { k: 'type', l: 'Unit', t: 'sel', def: 'Kitchen base unit', opts: Object.keys(TYPES) },
      { k: 'L', l: 'Run length (m)', def: 2.4 }, { k: 'n', l: 'No. of runs', def: 1 },
      { k: 'H', l: 'Height (0 = normal)', def: 0, more: true }, { k: 'D', l: 'Depth (0 = normal)', def: 0, more: true },
      { k: 'doors', l: 'Doors per run (0 = auto)', def: 0, more: true }, { k: 'drawers', l: 'Drawers per run', def: 0, more: true },
      { k: 'shelves', l: 'Shelves per run (0 = auto)', def: 0, more: true },
      { k: 'board', l: 'Carcass board', t: 'sel', def: BOARDS[0], opts: BOARDS, more: true },
      { k: 'doorFin', l: 'Door & drawer fronts', t: 'sel', def: 'Same board', opts: ['Same board', 'Laminate (HPL) fronts', 'Solid timber fronts', 'Mirror sliding doors'], more: true, when: r => r.type !== 'Open shelving' },
      { k: 'bench', l: 'Benchtop', t: 'sel', def: 'Laminate 33 mm', opts: ['None', 'Laminate 33 mm', 'Solid timber', 'Stone / solid surface'], more: true, when: r => TYPES[r.type]?.[3] },
      { k: 'sinkCut', l: 'Sink / basin cut-outs', def: 0, more: true, when: r => TYPES[r.type]?.[3] }, { k: 'tapHoles', l: 'Tap holes', def: 0, more: true, when: r => TYPES[r.type]?.[3] },
      { k: 'soft', l: 'Soft-close hinges & runners', t: 'bool', def: true, more: true },
      { k: 'handles', l: 'Handles', t: 'sel', def: 'Handles', opts: ['Handles', 'Knobs', 'None (finger pull)'], more: true },
      { k: 'back', l: 'Back panel (3 mm hardboard)', t: 'bool', def: true, more: true },
      { k: 'kick', l: 'Kickboard', t: 'bool', def: true, more: true, when: r => TYPES[r.type]?.[4] },
      { k: 'rail', l: 'Hanging rail', t: 'bool', def: true, more: true, when: r => r.type === 'Wardrobe' },
      { k: 'mirror', l: 'Mirror over (vanity)', t: 'bool', def: true, more: true, when: r => r.type === 'Vanity unit' },
    ], def: [
      { room: 'Kitchen', type: 'Kitchen base unit', L: 3.0, n: 1, drawers: 3, sinkCut: 1, tapHoles: 1 },
      { room: 'Kitchen', type: 'Kitchen wall unit', L: 2.4, n: 1 },
      { room: 'Bedroom 1', type: 'Wardrobe', L: 1.8, n: 1 },
    ] },
    { k: 'sheetL', l: 'Board sheet length', u: 'm', def: 2.4 }, { k: 'sheetW', l: 'Board sheet width', u: 'm', def: 1.2 },
    { k: 'hingesPerDoor', l: 'Hinges per door', def: 2 },
  ],
  compute: (p, ctx) => {
    const c = ctx.c, out: TOLine[] = [];
    const sheet = num(p.sheetL, 2.4) * num(p.sheetW, 1.2) || c.cabSheetM2;
    const board = new Map<string, ReturnType<typeof dim>[]>(), edge: ReturnType<typeof dim>[] = [], add = (m: Map<string, any[]>, k: string, d: any) => m.set(k, [...(m.get(k) || []), d]);
    const cnt = new Map<string, { desc: string; size?: string; unit: string; dims: ReturnType<typeof dim>[] }>();
    const count = (key: string, desc: string, q: number, note: string, unit = 'no', size?: string) => { if (!(q > 0)) return; const e = cnt.get(key) || { desc, unit, size, dims: [] }; e.dims.push(dim(q, [1], note)); cnt.set(key, e); };
    const lm = new Map<string, { desc: string; unit: string; size: string; per: number; ou: string; dims: ReturnType<typeof dim>[] }>();
    const run = (key: string, desc: string, unit: string, size: string, per: number, ou: string, d: ReturnType<typeof dim>) => { const e = lm.get(key) || { desc, unit, size, per, ou, dims: [] }; e.dims.push(d); lm.set(key, e); };
    const boardName = new Map<string, string>();
    for (const r of (p.rows || []) as any[]) {
      const T = TYPES[r.type] || TYPES['Kitchen base unit'], n = Math.max(0, Math.round(num(r.n, 1))), L = num(r.L);
      if (!n || !(L > 0)) continue;
      const H = num(r.H) > 0 ? num(r.H) : T[0], D = num(r.D) > 0 ? num(r.D) : T[1], nm = `${r.room ? `${r.room}: ` : ''}${r.type} ${L} m`;
      const bd = String(r.board || BOARDS[0]), bkey = `cab.board.${slug(bd)}`;
      boardName.set(bkey, bd);
      const parts = Math.max(0, ceilN(L / 0.9) - 1); // a partition every 900 mm
      const doors = r.type === 'Open shelving' ? 0 : num(r.doors) > 0 ? Math.round(num(r.doors)) : Math.max(1, ceilN(L / T[5]));
      const drawers = Math.max(0, Math.round(num(r.drawers)));
      const shelves = num(r.shelves) > 0 ? Math.round(num(r.shelves)) : Math.max(1, Math.floor(H / 0.35) - 1) * Math.max(1, parts + 1);
      // Carcass: 2 ends + bottom + top (or 2 top rails for bench units) + partitions + shelves
      add(board, bkey, dim(n * 2, [H, D], `${nm}: 2 ends`));
      add(board, bkey, dim(n, [L, D], `${nm}: bottom`));
      if (T[2]) add(board, bkey, dim(n, [L, D], `${nm}: top`)); else add(board, bkey, dim(n * 2, [L, 0.1], `${nm}: 2 top rails`));
      if (parts) add(board, bkey, dim(n * parts, [H, D], `${nm}: ${parts} partition(s) @ 900`));
      if (r.type !== 'Wardrobe' || !r.rail) add(board, bkey, dim(n * shelves, [r3(L / Math.max(1, parts + 1)), r3(D - 0.02)], `${nm}: ${shelves} shelves`));
      else add(board, bkey, dim(n * (parts + 1), [r3(L / Math.max(1, parts + 1)), r3(D - 0.02)], `${nm}: hat shelf over the rail`));
      // Drawer boxes: 2 sides + front + back (150 mm high) and a bottom, ~ 500 mm wide
      const dw = Math.min(0.5, L);
      if (drawers) add(board, bkey, dim(n * drawers, [r3(2 * D * 0.15 + 2 * dw * 0.15 + dw * D)], `${nm}: ${drawers} drawer boxes`));
      // Fronts (doors + drawer fronts) cover the face
      const fin = String(r.doorFin || 'Same board');
      if (doors + drawers > 0 && r.type !== 'Open shelving') {
        const face = dim(n, [L, H], `${nm}: door & drawer fronts`);
        if (fin === 'Same board') add(board, bkey, face);
        else if (fin === 'Mirror sliding doors') count(`cab.mirrordoor.${Math.round(L * 1000)}`, 'Mirror sliding wardrobe door set', n, nm, 'set', `${Math.round(L * 1000)} mm opening`);
        else run(`cab.front.${slug(fin)}`, fin.replace(' fronts', ' door & drawer fronts'), 'm²', '', 0, '', face);
        const doorW = doors ? L / doors : 0, frontH = drawers ? H - Math.min(H * 0.6, drawers * 0.18) : H;
        if (fin !== 'Mirror sliding doors') edge.push(dim(n, [r3(doors * 2 * (doorW + frontH) + drawers * 2 * (dw + 0.18))], `${nm}: door & drawer front edges`));
      }
      edge.push(dim(n, [r3(2 * H + 2 * L + shelves * L / Math.max(1, parts + 1) + parts * H)], `${nm}: front edges of carcass, shelves & partitions`));
      if (r.back) run('cab.back', 'Back panels 3 mm hardboard', 'm²', '2400 × 1200', 2.88, 'sheets', dim(n, [L, H], `${nm}: back`));
      if (T[4] && r.kick !== false) {
        run('cab.kick', 'Kickboard 150 mm', 'm', `${c.benchLen} m length`, c.benchLen, 'lengths', dim(n, [L], `${nm}: kickboard`));
        count('cab.legs', 'Adjustable cabinet legs', n * 2 * (parts + 2), `${nm}: 2 per end / partition`);
      }
      if (!T[4] && r.type === 'Kitchen wall unit') count('cab.hangbracket', 'Wall cabinet hanging brackets', n * 2, `${nm}: 2 per unit`);
      if (T[3] && r.bench && r.bench !== 'None') {
        run(`cab.bench.${slug(r.bench)}`, `Benchtop ${r.bench}`, 'm', `${Math.round((D + 0.02) * 1000)} mm deep, ${c.benchLen} m length`, c.benchLen, 'lengths', dim(n, [r3(L + 0.02)], `${nm}: benchtop with 20 mm overhang`));
        count('cab.sinkcut', 'Sink / basin cut-out in benchtop', n * num(r.sinkCut), nm);
        count('cab.taphole', 'Tap hole in benchtop', n * num(r.tapHoles), nm);
      }
      // Hardware
      const soft = r.soft !== false;
      if (fin !== 'Mirror sliding doors') count(soft ? 'cab.hinge.soft' : 'cab.hinge', soft ? 'Concealed hinges (soft-close)' : 'Concealed hinges', n * doors * num(p.hingesPerDoor, 2), `${nm}: ${doors} doors × ${num(p.hingesPerDoor, 2)}`);
      count(soft ? 'cab.runner.soft' : 'cab.runner', soft ? 'Drawer runners (soft-close)' : 'Drawer runners', n * drawers, `${nm}: ${drawers} drawers`, 'pairs');
      const h = String(r.handles || 'Handles');
      if (h !== 'None (finger pull)' && fin !== 'Mirror sliding doors') count(h === 'Knobs' ? 'cab.knob' : 'cab.handle', h === 'Knobs' ? 'Cabinet knobs' : 'Cabinet handles', n * (doors + drawers), `${nm}: doors + drawers`);
      count('cab.shelfpin', 'Shelf supports (pins)', n * shelves * 4, `${nm}: 4 per shelf`);
      if (r.type === 'Wardrobe' && r.rail) {
        run('cab.rail', 'Hanging rail (chrome oval)', 'm', `${c.benchLen} m length`, c.benchLen, 'lengths', dim(n * (parts + 1), [r3(L / Math.max(1, parts + 1))], `${nm}: rail per bay`));
        count('cab.railbracket', 'Hanging rail end brackets', n * (parts + 1) * 2, `${nm}: 2 per rail`, 'no');
      }
      if (r.type === 'Vanity unit' && r.mirror) count(`cab.mirror.${Math.round(L * 1000)}`, 'Mirror (polished edge) with fixings', n, nm, 'no', `${Math.round(L * 1000)} × 900 mm`);
    }
    for (const [key, ds] of board) out.push(line(key, 'cabinets', `Cabinet board ${boardName.get(key) || ''}`.trim(), 'm²', ds, { size: `${num(p.sheetL, 2.4) * 1000} × ${num(p.sheetW, 1.2) * 1000}`, per: r3(sheet), orderUnit: 'sheets' }));
    for (const [key, e] of lm) out.push(line(key, 'cabinets', e.desc, e.unit, e.dims, e.per ? { size: e.size, per: e.per, orderUnit: e.ou } : {}));
    if (edge.length) out.push(line('cab.edging', 'cabinets', 'Edging tape (iron-on)', 'm', edge, { size: `${c.edgingRollM} m roll`, per: c.edgingRollM, orderUnit: 'rolls' }));
    for (const [key, e] of cnt) out.push(line(key, 'cabinets', e.desc, e.unit, e.dims, { noWaste: true, size: e.size, ...(e.unit === 'pairs' ? { orderUnit: 'pairs', per: 1 } : {}) }));
    return out;
  },
};
