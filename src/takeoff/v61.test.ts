/**
 * v6.1 Take-Off depth tests (made-up numbers only — public repo).
 */
import { describe, it, expect } from 'vitest';
import { computeTakeoff, upgradeElement } from './engine';
import { KINDS } from './kinds';
import { defaultTakeoff, TakeoffState, TOElement } from './model';
import { runChecks, parseReviewNotes, reviewPack } from './check';
import { defaultState } from '../store';
import { addRowsToBoq } from './boq';

const defaults = (kind: string) => Object.fromEntries(KINDS.find(k => k.id === kind)!.fields.map(f => [f.k, JSON.parse(JSON.stringify(f.def))]));
const el = (kind: string, params: Record<string, any> = {}, id = kind, name = kind): TOElement => ({ id, kind, name, on: true, params: { ...defaults(kind), ...params } });
const plain = (elements: TOElement[]): TakeoffState => {
  const t = defaultTakeoff();
  t.settings.jackStuds = false; t.settings.lintels = false;
  t.settings.waste = Object.fromEntries(Object.keys(t.settings.waste).map(k => [k, 0]));
  return { ...t, elements };
};
const sum = (t: TakeoffState) => computeTakeoff(t).summary;
const row = (t: TakeoffState, key: string) => sum(t).find(r => r.key === key);
const rowP = (t: TakeoffState, prefix: string) => sum(t).find(r => r.key.startsWith(prefix));
const g0 = () => ({ ...defaults('stumps').groups[0] });

describe('v6.1 stumps in groups', () => {
  it('sloping site: every row gets its own length, pieces cut whole from the auto stock length', () => {
    const t = plain([el('stumps', { groups: [{ ...g0(), L: 3.6, W: 3.6, rowSp: 1.8, sp: 1.8, H: 1.0, H2: 2.0, padL: 0, bolts: 0, antcaps: false }] })]);
    const s = rowP(t, 'stump.')!;
    expect(s.net).toBeCloseTo(3 * (1.0 + 1.5 + 2.0), 3); // 3 rows × 3 stumps
    expect(s.per).toBe(2.1); // tallest 2.0 m → 2.1 m stock
    // 1.0 m: 2 per length → 1.5; 1.5 m: 3 lengths; 2.0 m: 3 lengths
    expect(s.order).toBe(8);
  });
  it('a grid and an off-grid count group add up; ant caps and bolts per stump', () => {
    const t = plain([el('stumps', { groups: [{ ...g0(), L: 10, W: 6 }, { ...g0(), name: 'Verandah posts', layout: 'Count', n: 4, H: 3 }] })]);
    expect(row(t, 'stump.antcap')!.net).toBe(35 + 4);
    expect(row(t, 'stump.bolts')!.net).toBe((35 + 4) * 2);
    // same size, different stock length → its own row
    expect(sum(t).filter(r => r.key.startsWith('stump.hwd')).length).toBe(2);
  });
  it('old one-grid stumps open as one group with the same quantities and key', () => {
    const old: TOElement = { id: 's', kind: 'stumps', name: 'Stumps', on: true, params: { n: 0, L: 10, W: 6, rowSp: 1.8, sp: 1.8, H: 2, size: 'HWD 125x125', len: 2, padL: 0.45, padW: 0.45, padD: 0.6, bolts: 2, antcaps: true, mix: 'preset' } };
    const up = upgradeElement(old, [old]);
    expect(up.params.groups).toHaveLength(1);
    const s = row(plain([old]), 'stump.hwd-125x125')!;
    expect(s.net).toBeCloseTo(35 * 2, 3);
    expect(s.order).toBe(35);
  });
});

describe('v6.1 slab, edge beam, blockwork', () => {
  it('edge beam follows the slab perimeter plus extra beams', () => {
    const slab = el('slab', { L: 10, W: 6 }, 'sl', 'Slab');
    const t = plain([slab, el('edgeBeam', { slab: 'sl', extra: 5, bars: 4, dia: 12 })]);
    expect(row(t, 'reo.n12')!.net).toBeCloseTo(4 * (32 + 5 + 0.3), 3);
    const t2 = plain([el('slab', { L: 10, W: 6, perim: 40, thick: 0.1 }, 'sl'), el('edgeBeam', { slab: 'sl', extra: 0 })]);
    expect(row(t2, 'form.edge')!.net).toBeCloseTo(40 * 0.1, 3);
    expect(row(t2, 'reo.n12')!.net).toBeCloseTo(4 * 40.3, 3);
  });
  it('blockwork deducts the doors and windows that pick it', () => {
    const bw = el('blockwork', { L: 10, H: 2.4, ddt: 0, barSp: 0 }, 'bw', 'Block walls');
    const ops = el('openings', { rows: [{ type: 'window', label: 'W1', w: 1.2, h: 1.0, n: 2, loc: 'external', style: 'Awning', wall: 'bw' }] });
    const t = plain([bw, ops]);
    expect(row(t, 'mas.blocks')!.net).toBeCloseTo((24 - 2.4) * 12.5, 2);
    expect(row(t, 'mas.lintel.1600')!.net).toBe(2);
  });
});

describe('v6.1 doors & windows per row', () => {
  it('each row picks its own wall', () => {
    const A = el('walls', { H: 2.4, rows: [{ name: 'A', type: 'external', length: 6 }] }, 'A', 'House walls');
    const B = el('walls', { H: 2.4, rows: [{ name: 'B', type: 'external', length: 6 }] }, 'B', 'Store walls');
    const base = plain([A, B]);
    const studsOf = (t: TakeoffState, id: string) => computeTakeoff(t).byElement[id].find(l => l.key.startsWith('frm.studs'))!.net;
    const ops = el('openings', { rows: [{ type: 'door', label: 'D1', w: 0.82, h: 2.04, n: 1, loc: 'external', style: 'Solid core', wall: 'B' }] });
    const t = plain([A, B, ops]);
    expect(studsOf(t, 'A')).toBeCloseTo(studsOf(base, 'A'), 3);
    expect(studsOf(t, 'B')).toBeCloseTo(studsOf(base, 'B') - 2.04, 3);
  });
  it('old typed wall names still find their wall', () => {
    const A = el('walls', {}, 'A', 'Main walls');
    const ops: TOElement = { ...el('openings'), params: { ...defaults('openings'), walls: 'main walls' } };
    expect(upgradeElement(ops, [A, ops]).params.walls).toBe('A');
  });
  it('security doors, grilles, bars by default, locks and closers per row', () => {
    const ops = el('openings', { rows: [
      { type: 'door', label: 'D1', w: 0.82, h: 2.04, n: 2, loc: 'external', style: 'Solid core', security: 'Security door (steel grille)', closer: true, lock: 'Lever set + deadbolt' },
      { type: 'window', label: 'W1', w: 1.2, h: 0.9, n: 3, loc: 'external', style: 'Louvre' },
      { type: 'window', label: 'W2', w: 0.6, h: 0.6, n: 1, loc: 'external', style: 'Awning', security: 'Steel grille', glass: 'Obscure (frosted)' },
    ] });
    const t = plain([el('walls'), ops]);
    expect(row(t, 'sec.door.grille.820x2040')!.net).toBe(2);
    expect(row(t, 'door.closer')!.net).toBe(2);
    expect(row(t, 'door.lock.lever-deadbolt')!.net).toBe(2);
    expect(row(t, 'door.deadlock')).toBeUndefined();
    expect(row(t, 'sec.grille.600x600')!.net).toBe(1);
    expect(row(t, 'win.bars')!.net).toBeCloseTo(3 * 9 * 0.9, 3); // W1 only: 1.2 ÷ 0.12 − 1 = 9 bars
    expect(rowP(t, 'win.awning.600x600.obscure')).toBeTruthy();
  });
});

describe('v6.1 stairs', () => {
  it('landings share the rise; timber landing gets posts, bearers, joists and decking', () => {
    const t = plain([el('stumps'), el('stairs', { rise: 2.4, flights: 2, maxRiser: 0.18, W: 1.0, landL: 1.0, landW: 0 })]);
    const r = computeTakeoff(t).byElement.stairs;
    // 1.2 m per flight → 7 risers, 6 treads per flight, 2 flights
    expect(r.find(l => l.key.startsWith('stair.tread'))!.net).toBeCloseTo(12 * 1.0, 3);
    expect(r.find(l => l.key.startsWith('stair.stringer'))!.dims[0].t).toBe(4);
    expect(r.find(l => l.key === 'stair.landpost.100x100')!.dims[0]).toMatchObject({ t: 4, d: [1.8] });
  });
  it('Auto follows the foundation: slab job → concrete, stumps → timber', () => {
    const slabJob = computeTakeoff(plain([el('slab'), el('stairs')])).byElement.stairs;
    expect(slabJob.some(l => l.key === 'form.stairs')).toBe(true);
    const stumpJob = computeTakeoff(plain([el('stumps'), el('stairs')])).byElement.stairs;
    expect(stumpJob.some(l => l.key.startsWith('stair.stringer'))).toBe(true);
  });
});

describe('v6.1 roof parts', () => {
  it('valleys from span and pitch; gutter and downpipe parts', () => {
    const t = plain([el('roof', { type: 'Gable', L: 10, W: 6, pitch: 22.5, eaves: 0.6, valleys: 1, valley: 0, dp: 2, dpLen: 3, consumables: false })]);
    const run = 3.6, rise = run * Math.tan(22.5 * Math.PI / 180);
    expect(row(t, 'roof.valley')!.net).toBeCloseTo(Math.sqrt(2 * run * run + rise * rise), 2);
    expect(row(t, 'roof.gutterstop')!.net).toBe(4);
    expect(row(t, 'roof.gutteroutlet')!.net).toBe(2);
    expect(row(t, 'roof.dpbend')!.net).toBe(6);
  });
});

describe('v6.1 walls per run', () => {
  it('runs with their own height are counted per height', () => {
    const t = plain([el('walls', { H: 2.4, rows: [{ name: 'A', type: 'external', length: 6 }, { name: 'B', type: 'external', length: 3, H: 3.0 }] })]);
    expect(rowP(t, 'frm.studs')!.net).toBeCloseTo(11 * 2.4 + 6 * 3.0, 3);
  });
  it('a run with its own lining gets its own lining line', () => {
    const t = plain([el('walls', { H: 2.4, lining: 'Plywood 4 mm', rows: [{ name: 'A', type: 'internal', length: 5 }, { name: 'Wet', type: 'internal', length: 2, lining: 'Fibre cement 6 mm' }] })]);
    expect(row(t, 'lin.fibre-cement-6-mm')!.net).toBeCloseTo(2 * 2 * 2.4, 3);
    expect(row(t, 'lin.plywood-4-mm')!.net).toBeCloseTo(2 * 5 * 2.4, 3);
  });
});

describe('v6.1 consumables', () => {
  const walls = () => el('walls', { H: 2.4, rows: [{ name: 'W', type: 'internal', length: 10 }] });
  it('come from the element and can be switched off per element or per trade', () => {
    const t = plain([walls()]);
    const ln = row(t, 'cons.liningnail')!;
    expect(ln.net).toBeCloseTo(2 * 10 * 2.4, 3);
    expect(ln.order).toBe(Math.ceil(48 / 25));
    expect(ln.cons).toBe(true);
    expect(row(plain([el('walls', { ...walls().params, consumables: false })]), 'cons.liningnail')).toBeUndefined();
    const off = plain([walls()]); off.settings.consOff = { linings: true };
    expect(row(off, 'cons.liningnail')).toBeUndefined();
    const rate = plain([walls()]); rate.settings.consRates = { liningnail: 10 };
    expect(row(rate, 'cons.liningnail')!.order).toBe(5);
  });
});

describe('v6.1 electrical and plumbing', () => {
  it('old electrical opens with the same items, keys and switch count', () => {
    const old: TOElement = { id: 'e', kind: 'electrical', name: 'E', on: true, params: { lights: 6, ptsD: 6, ptsS: 0, switches: 0, fans: 0, ext: 2, smoke: 1, mains: 15, solar: false } };
    const t = plain([old]);
    expect(row(t, 'ele.light')!.net).toBe(6);
    expect(row(t, 'ele.gpo2')!.net).toBe(6);
    expect(row(t, 'ele.ext')!.net).toBe(2);
    expect(row(t, 'ele.switch')!.net).toBe(3);
    expect(row(t, 'ele.cable15')!.net).toBeCloseTo((6 + 2 + 1 + 3) * 8, 3);
    expect(row(t, 'ele.mcb')!.net).toBe(Math.ceil(12 / 10) + Math.ceil(6 / 8));
  });
  it('measured cable runs replace the allowance; flood lights with sensors', () => {
    const t = plain([el('electrical', { rows: [{ room: 'Yard', type: 'Flood light + sensor', n: 2, run: 15 }, { room: 'Living', type: 'Downlight LED', n: 4, run: 0 }], consumables: false })]);
    expect(row(t, 'ele.flood.sensor')!.net).toBe(2);
    expect(row(t, 'ele.cable15')!.net).toBeCloseTo(2 * 15 + 4 * 8 + 2 * 8, 3); // + 2 auto switches (4 downlights ÷ 2)
  });
  it('old plumbing keeps its fixtures and its cold water allowance', () => {
    const old: TOElement = { id: 'p', kind: 'plumbing', name: 'P', on: true, params: { wc: 1, basin: 1, sink: 1, shower: 1, laundry: 0, gardenTap: 1, hws: 0, tank: 1, tankL: 9000, septic: 1, waterLm: 0, drainMain: 10, waterPipe: '20 mm PVC pressure' } };
    const t = plain([old]);
    for (const k of ['plb.wc', 'plb.basin', 'plb.sink', 'plb.shower', 'plb.tank', 'plb.septic']) expect(row(t, k)!.net, k).toBe(1);
    expect(row(t, 'plb.waterpipe')!.net).toBeCloseTo(5 * 6, 3);
    expect(row(t, 'plb.hotpipe')).toBeUndefined();
    expect(row(t, 'plb.dwv100')!.net).toBeCloseTo(4 + 10, 3);
  });
  it('per-fixture choices: double bowl sink, separate taps, measured hot and cold runs, vents', () => {
    const t = plain([el('plumbing', { mainLm: 0, drainMain: 0, vents: 1, tank: 0, consumables: false, rows: [
      { room: 'Kitchen', type: 'Kitchen sink', n: 1, bowls: '2', taps: 'Separate hot & cold', mount: 'Wall', coldM: 4, hotM: 6, wasteM: 3 },
    ] })]);
    expect(row(t, 'plb.sink.2bowl')!.net).toBe(1);
    expect(row(t, 'plb.tap.pillar.wall')!.net).toBe(2);
    expect(row(t, 'plb.waterpipe')!.net).toBeCloseTo(4, 3);
    expect(row(t, 'plb.hotpipe')!.net).toBeCloseTo(6, 3);
    expect(row(t, 'plb.trap.p-trap.50')!.net).toBe(2);
    expect(row(t, 'plb.dwv50')!.net).toBeCloseTo(3, 3);
    expect(row(t, 'plb.vent')!.net).toBeCloseTo(3, 3);
  });
});

describe('v6.1 septic and joinery', () => {
  it('poly tank: hole with working space, backfill and cart-away of what the tank takes', () => {
    const t = plain([el('septic', { tankType: 'Poly (plastic) septic tank', n: 1, tL: 2.4, tW: 1.2, tD: 1.5, bed: 0.1, disposal: 'None', inletLm: 0, outletLm: 0, consumables: false })]);
    const dig = (2.4 + 0.3) * (1.2 + 0.3) * 1.6;
    expect(row(t, 'exc.dig')!.net).toBeCloseTo(dig, 3);
    expect(row(t, 'exc.backfill')!.net).toBeCloseTo(dig - 2.4 * 1.2 * 1.6, 3);
    expect(row(t, 'sep.tank.poly')!.net).toBe(1);
  });
  it('every septic route and disposal works', () => {
    for (const tankType of ['Precast concrete tank', 'Concrete tank (cast on site)', 'Blockwork tank']) for (const disposal of ['Absorption trench', 'Soakaway pit']) {
      const r = computeTakeoff(plain([el('septic', { tankType, disposal })]));
      expect(r.errors).toEqual([]);
      expect(r.summary.every(s => Number.isFinite(s.order) && s.order >= 0)).toBe(true);
    }
  });
  it('kitchen base units: doors, soft-close hinges, legs, benchtop, sheets', () => {
    const t = plain([el('cabinets', { rows: [{ room: 'Kitchen', type: 'Kitchen base unit', L: 3.0, n: 1, drawers: 0, sinkCut: 1, tapHoles: 1, soft: true, back: true, kick: true, bench: 'Laminate 33 mm', board: 'Melamine board 16 mm', doorFin: 'Same board', handles: 'Handles' }], consumables: false })]);
    expect(row(t, 'cab.hinge.soft')!.net).toBe(7 * 2); // 3.0 ÷ 0.45 → 7 doors
    expect(row(t, 'cab.legs')!.net).toBe(2 * (3 + 2)); // 3 partitions + 2 ends
    expect(row(t, 'cab.bench.laminate-33-mm')!.net).toBeCloseTo(3.02, 3);
    expect(row(t, 'cab.sinkcut')!.net).toBe(1);
    expect(row(t, 'cab.board.melamine-board-16-mm')!.order).toBeGreaterThan(0);
  });
});

describe('v6.1 Project Check', () => {
  it('flags a second Painting, a link to a removed item and steep stairs', () => {
    const t = plain([el('walls'), el('painting', {}, 'p1'), el('painting', {}, 'p2'), el('stairs', { rise: 1.0, maxRiser: 0.25 })]);
    const r = computeTakeoff(t);
    const s: any = { ...defaultState(), takeoff: t };
    s.categories = addRowsToBoq(s, r.summary.filter(x => !x.info).slice(0, 1)).categories;
    s.categories[0].items.push({ ...s.categories.flatMap((c: any) => c.items).find((i: any) => i.takeoffKey), id: 'x', takeoffKey: 'gone.key', description: 'Old row' });
    const issues = runChecks(s, t, r);
    expect(issues.some(i => i.level === 'error' && /Painting/.test(i.text))).toBe(true);
    expect(issues.some(i => i.orphanItemId === 'x')).toBe(true);
    expect(issues.some(i => /risers come out/.test(i.text))).toBe(true);
    const pack = reviewPack({ ...s, project: { ...s.project, name: 'Secret job' } }, t, r, issues, true);
    expect(pack).not.toContain('Secret job');
    expect(pack).toContain('TAKE-OFF SUMMARY');
  });
  it('review notes split on numbers and bullets', () => {
    expect(parseReviewNotes('1. First thing\n   carries on\n2) Second\n- Third\n\nFourth para')).toEqual(['First thing carries on', 'Second', 'Third', 'Fourth para']);
  });
});
