/**
 * Take-off engine tests. All numbers here are made up for testing — no real job data.
 */
import { describe, it, expect } from 'vitest';
import { computeTakeoff, orderQty, takeoffQtyMap } from './engine';
import { KINDS } from './kinds';
import { defaultTakeoff, normalizeTakeoff, TakeoffState, TOElement } from './model';
import { addRowsToBoq, linkedItems, boqTradeFor } from './boq';
import { buildRoughModel, ROUGH_DEFAULTS } from './rough';
import { matchPriceEntry, looseMaterial } from './match';
import { defaultState } from '../store';
import { recalculate } from '../engine';
import type { AppState } from '../types';

const defaults = (kind: string) => Object.fromEntries(KINDS.find(k => k.id === kind)!.fields.map(f => [f.k, JSON.parse(JSON.stringify(f.def))]));
const el = (kind: string, params: Record<string, any> = {}, id = kind): TOElement => ({ id, kind, name: kind, on: true, params: { ...defaults(kind), ...params } });
const plain = (elements: TOElement[]): TakeoffState => {
  const t = defaultTakeoff();
  t.settings.jackStuds = false; t.settings.lintels = false;
  t.settings.waste = Object.fromEntries(Object.keys(t.settings.waste).map(k => [k, 0]));
  return { ...t, elements };
};
const row = (t: TakeoffState, prefix: string) => computeTakeoff(t).summary.find(r => r.key.startsWith(prefix));

describe('take-off engine', () => {
  it('every element type computes with its default inputs', () => {
    const t = { ...defaultTakeoff(), elements: KINDS.map(k => el(k.id)) };
    const res = computeTakeoff(t);
    expect(res.errors).toEqual([]);
    const startsEmpty = (k: typeof KINDS[number]) => k.fields.some(f => f.t === 'rows' && !(f.def as any[]).length);
    for (const k of KINDS) if (!startsEmpty(k)) expect(res.byElement[k.id]?.length ?? 0, k.id).toBeGreaterThan(0);
  });

  it('studs: (spacings + 1) × height, ordered in stock lengths', () => {
    const t = plain([el('walls', { H: 2.4, rows: [{ name: 'W', type: 'external', length: 6 }] })]);
    const studs = row(t, 'frm.studs')!;
    expect(studs.net).toBeCloseTo((Math.ceil(6 / 0.6) + 1) * 2.4, 3);
    expect(studs.order).toBe(Math.ceil(studs.net / 3));
    expect(row(t, 'frm.topplate')!.net).toBeCloseTo(6, 3);
  });

  it('openings are deducted from studs and the bottom plate loses door widths', () => {
    const walls = el('walls', { H: 2.4, rows: [{ name: 'W', type: 'external', length: 8 }] });
    const before = row(plain([walls]), 'frm.studs')!.net;
    const ops = el('openings', { rows: [{ type: 'door', label: 'D', w: 1, h: 2, n: 1, loc: 'external', style: 'Solid core' }] });
    const t = plain([walls, ops]);
    expect(row(t, 'frm.studs')!.net).toBeCloseTo(before - 2, 3);
    expect(row(t, 'frm.botplate')!.net).toBeCloseTo(7, 3);
  });

  it('trimmer studs and lintels are added when switched on', () => {
    const walls = el('walls', { H: 2.4, rows: [{ name: 'W', type: 'external', length: 8 }] });
    const ops = el('openings', { rows: [{ type: 'window', label: 'W', w: 1, h: 1, n: 2, loc: 'external', style: 'Louvre' }] });
    const off = plain([walls, ops]);
    const on = { ...off, settings: { ...off.settings, jackStuds: true, lintels: true } };
    expect(row(on, 'frm.studs')!.net).toBeGreaterThan(row(off, 'frm.studs')!.net);
    expect(computeTakeoff(on).summary.some(r => /lintel/i.test(r.desc))).toBe(true);
    expect(computeTakeoff(off).summary.some(r => /lintel/i.test(r.desc))).toBe(false);
  });

  it('waste is added per trade before rounding up', () => {
    const t = plain([el('walls', { H: 2.4, rows: [{ name: 'W', type: 'external', length: 6 }] })]);
    t.settings.waste.carpentry = 10;
    const studs = row(t, 'frm.studs')!;
    expect(studs.wastePct).toBe(10);
    expect(studs.gross).toBeCloseTo(studs.net * 1.1, 3);
    expect(studs.order).toBe(Math.ceil(studs.gross / 3 - 1e-9));
  });

  it('budget and standard mixes give different cement for the same slab', () => {
    const slab = el('slab', { L: 5, W: 4 });
    const budget = plain([slab]);
    const standard = { ...budget, settings: { ...budget.settings, mixPreset: 'standard' as const } };
    const cem = (t: TakeoffState) => computeTakeoff(t).summary.find(r => /cement/i.test(r.desc))!.net;
    expect(cem(standard)).toBeGreaterThan(cem(budget));
  });

  it('manual lines: times × dims, deductions subtract, stock rounding', () => {
    const t = plain([el('manual', { rows: [
      { desc: 'Test rail', size: 'X', trade: 'external', unit: 'm', t: 2, d1: 4, d2: 1, d3: 1, ddt: false, per: 6, orderUnit: 'lengths' },
      { desc: 'Test rail', size: 'X', trade: 'external', unit: 'm', t: 1, d1: 1.5, d2: 1, d3: 1, ddt: true, per: 6, orderUnit: 'lengths' },
    ] })]);
    const r = row(t, 'man.')!;
    expect(r.net).toBeCloseTo(6.5, 3);
    expect(r.order).toBe(2);
  });

  it('bulk materials round up to the step but keep their unit', () => {
    expect(orderQty({ gross: 1.1, per: 0.5, bulk: true, unit: 'm³', orderUnit: 'm³' })).toBe(1.5);
    expect(orderQty({ gross: 7.01, per: 0, bulk: false, unit: 'no', orderUnit: 'no' })).toBe(8);
    expect(orderQty({ gross: 0, per: 3, bulk: false, unit: 'm', orderUnit: 'lengths' })).toBe(0);
  });

  it('turning an element off removes its quantities', () => {
    const t = plain([{ ...el('walls'), on: false }]);
    expect(computeTakeoff(t).summary).toEqual([]);
  });

  it('older saves get the missing settings filled in', () => {
    const n = normalizeTakeoff({ elements: [], settings: { c: { studSpacing: 0.45 } } } as any);
    expect(n.settings.c.studSpacing).toBe(0.45);
    expect(n.settings.c.dryVolume).toBe(1.54);
    expect(n.settings.mixPreset).toBe('budget');
  });

  it('rough estimate builds a full model with no errors', () => {
    for (const floor of ['Raised on stumps', 'Concrete slab'] as const) for (const roof of ['Gable', 'Hip', 'Dutch gable', 'Skillion'] as const) {
      const els = buildRoughModel({ ...ROUGH_DEFAULTS, floor, roof, verandahL: 6, verandahW: 2, fence: 20 });
      const res = computeTakeoff({ ...defaultTakeoff(), elements: els });
      expect(res.errors, `${floor} ${roof}`).toEqual([]);
      expect(res.summary.length).toBeGreaterThan(40);
    }
  });
});

describe('take-off ⇄ BOQ', () => {
  it('linked BOQ rows follow the take-off, and a typed quantity wins', () => {
    const t = plain([el('walls', { H: 2.4, rows: [{ name: 'W', type: 'external', length: 6 }] })]);
    let s: AppState = { ...defaultState(), takeoff: t };
    const rows = computeTakeoff(t).summary.filter(r => !r.info);
    s = { ...s, categories: addRowsToBoq(s, rows).categories };
    s = recalculate(s);
    const links = linkedItems(s);
    expect(links.size).toBe(rows.length);
    const studKey = rows.find(r => r.key.startsWith('frm.studs'))!.key;
    const qty = () => recalculate(s).categories.flatMap(c => c.items).find(i => i.takeoffKey === studKey)!.qty;
    expect(qty()).toBe(takeoffQtyMap(t).get(studKey)!.order);
    // change the wall: the linked row follows
    const longer = { ...t, elements: [{ ...t.elements[0], params: { ...t.elements[0].params, rows: [{ name: 'W', type: 'external', length: 12 }] } }] };
    s = { ...s, takeoff: longer };
    expect(qty()).toBe(takeoffQtyMap(longer).get(studKey)!.order);
    // type over it
    s = { ...s, categories: s.categories.map(c => ({ ...c, items: c.items.map(i => i.takeoffKey === studKey ? { ...i, overrides: { ...i.overrides, qty: 99 } } : i) })) };
    expect(qty()).toBe(99);
    // adding again does not duplicate
    expect(addRowsToBoq(s, rows).added).toBe(0);
  });
});

describe('take-off price matching (made-up price list)', () => {
  const pe = (id: string, description: string, size = '', rate = 10) => ({ id, description, size, rate, supplierName: 'Test Supplier', quoteRef: 'Q1' } as any);
  const db = [
    pe('t1', 'DAR 75 X 50 / 3.0 Mtr', '', 12), pe('t2', 'DAR 75 X 50 / 6.0 Mtr', '', 25), pe('t3', 'HARDWOOD DR 75MM X 50MM X 3.0M', '', 11),
    pe('g1', 'Gutter clips zinc'), pe('g2', 'PVC Gutter 5.8m', '5.8m', 40), pe('s1', 'Roof & gutter sealant'),
    pe('p1', 'Common Plywood - 2400mm x 1200mm x 4mm', '', 30), pe('p2', 'Common Plywood - 2400mm x 1200mm x 17mm', '', 90),
    pe('h1', 'Hinges brass 100mm'),
  ];
  it('timber matches cross-section and stock length, cheapest first', () => {
    expect(matchPriceEntry('Wall studs', '75x50 × 3 m', db)?.id).toBe('t3');
    expect(matchPriceEntry('Top plate', '50x75 × 6 m', db)?.id).toBe('t2');
    expect(matchPriceEntry('Wall studs', '75x50 × 4.2 m', db)).toBeNull();
  });
  it('words: accessories and wrong lengths are not taken for the main item', () => {
    expect(matchPriceEntry('Gutter', '5.8 m length', db)?.id).toBe('g2');
    expect(matchPriceEntry('Gutter', '2.4 m length', db)).toBeNull();
    expect(matchPriceEntry('Wall lining Plywood 4 mm', '2400 × 1200', db)?.id).toBe('p1');
  });
  it('loose names only match whole words outside brackets', () => {
    const mats = [{ id: 'm1', name: 'Hinges', descriptionAliases: [], priceEntryIds: ['h1'] }, { id: 'm2', name: 'Corrugated Roofing Sheet', descriptionAliases: [], priceEntryIds: [] }] as any;
    expect(looseMaterial('Gate (frame, mesh, hinges, latch)', mats)).toBeNull();
    expect(looseMaterial('Butt hinges 100 mm', mats)?.id).toBe('m1');
  });
});

describe('take-off rows land in the right BOQ category', () => {
  it('roof framing goes to Roofing, floor framing and stairs to Foundation, wall framing stays with Walling', () => {
    expect(boqTradeFor('roof.chord.100x50', 'carpentry').cat).toBe('roofing');
    expect(boqTradeFor('frm.joist.150x50', 'carpentry').cat).toBe('foundation');
    expect(boqTradeFor('stair.tread.250x38', 'carpentry').cat).toBe('foundation');
    expect(boqTradeFor('frm.studs.75x50', 'carpentry').cat).toBe('walling');
    expect(boqTradeFor('roof.sheet.corrugated', 'roofing').cat).toBe('roofing');
  });
});
