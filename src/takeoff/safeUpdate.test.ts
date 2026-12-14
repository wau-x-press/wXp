/** v6.4 safe updates, the new SketchUp lines and the By element view. Made-up model, no real data. */
import { describe, it, expect } from 'vitest';
import { parseSuFile, diffImport, applyImport, suElement, otherModel, suKey, SuRow } from './sketchup';
import { computeTakeoff } from './engine';
import { defaultTakeoff, TakeoffState } from './model';
import { addRowsToBoq, applyOldRates, rateOffers } from './boq';

const item = (part: string, line: string, size: string, qty: number, unit: string, attrs: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  ({ key: `${part}:${line}:${size}`, partId: part, builder: line.split('.')[0], trade: 'carpentry', group: line, line, description: line, size, qty, unit, attrs, ...extra });
const read = (items: unknown[], model = 'house') => parseSuFile(JSON.stringify({ format: 'wxp-takeoff', schemaVersion: 1, model, items }));
const bring = (t: TakeoffState, items: unknown[], accept: string[] = [], model = 'house') => {
  const f = read(items, model);
  const d = diffImport((suElement(t)?.params.rows || []) as SuRow[], f);
  return { d, t: applyImport(t, d, 'x', f, 0, new Set(accept)) };
};
const rows = (t: TakeoffState) => suElement(t)!.params.rows as SuRow[];
const edit = (t: TakeoffState, key: string, qty: number): TakeoffState => ({
  ...t, elements: t.elements.map(e => ({ ...e, params: { ...e.params, rows: e.params.rows.map((r: SuRow) => (r.key === key ? { ...r, qty } : r)) } })),
});

describe('safe update', () => {
  const start = () => bring(defaultTakeoff(), [item('p1', 'floor.bearers', '100x75', 20, 'm'), item('p1', 'floor.joists', '100x50', 40, 'm')]).t;

  it('a size change updates the row in place and keeps the typed quantity', () => {
    const t = edit(start(), 'p1:floor.bearers:100x75', 24);
    const u = bring(t, [item('p1', 'floor.bearers', '150x75', 22, 'm'), item('p1', 'floor.joists', '100x50', 40, 'm')]);
    expect(u.d.added).toHaveLength(0);
    expect(u.d.gone).toHaveLength(0);
    expect(u.d.missing).toHaveLength(0);
    expect(u.d.kept[0]).toMatchObject({ yours: 24, sketchup: 22, was: 20, sizeFrom: '100x75' });
    expect(u.d.moved).toHaveLength(1);
    expect(rows(u.t).find(r => r.key === 'p1:floor.bearers:150x75')!.qty).toBe(24);
  });

  it('takes the model figure only when asked', () => {
    const t = edit(start(), 'p1:floor.bearers:100x75', 24);
    const u = bring(t, [item('p1', 'floor.bearers', '150x75', 22, 'm'), item('p1', 'floor.joists', '100x50', 40, 'm')], ['p1:floor.bearers:150x75']);
    expect(rows(u.t).find(r => r.key === 'p1:floor.bearers:150x75')!.qty).toBe(22);
  });

  it('keeps a typed row that left the model, removes an untouched one, and unmarks it if it returns', () => {
    const t = edit(start(), 'p1:floor.bearers:100x75', 24);
    const u = bring(t, []);
    expect(u.d.missing.map(r => r.key)).toEqual(['p1:floor.bearers:100x75']);
    expect(u.d.gone.map(r => r.key)).toEqual(['p1:floor.joists:100x50']);
    const sum = computeTakeoff(u.t).summary.find(r => r.key === 'su.floor.bearers.100x75')!;
    expect(sum.net).toBe(24);
    expect(sum.detail?.missing).toBe(true);
    const back = bring(u.t, [item('p1', 'floor.bearers', '100x75', 20, 'm')]);
    expect(rows(back.t)[0].missing).toBeFalsy();
    expect(rows(back.t)[0].qty).toBe(24);
  });

  it('does not guess when two sizes could be either', () => {
    const t = bring(defaultTakeoff(), [item('p1', 'wall.studs', '75x50', 10, 'm'), item('p1', 'wall.studs', '100x50', 5, 'm')]).t;
    const u = bring(edit(t, 'p1:wall.studs:75x50', 12), [item('p1', 'wall.studs', '90x45', 10, 'm'), item('p1', 'wall.studs', '140x45', 5, 'm')]);
    expect(u.d.missing).toHaveLength(1);
    expect(u.d.gone).toHaveLength(1);
    expect(u.d.added).toHaveLength(2);
  });

  it('keeps a row copied in the app', () => {
    const t = start();
    const el = suElement(t)!;
    el.params.rows.push({ ...el.params.rows[0], qty: 3 });
    const u = bring(t, [item('p1', 'floor.bearers', '100x75', 20, 'm'), item('p1', 'floor.joists', '100x50', 40, 'm')]);
    expect(rows(u.t)).toHaveLength(3);
    expect(rows(u.t)[2]).toMatchObject({ key: '', qty: 3 });
  });

  it('warns about another model', () => {
    const t = start();
    expect(otherModel(t, read([item('p1', 'floor.bearers', '100x75', 20, 'm')]))).toBe('');
    expect(otherModel(t, read([item('p1', 'floor.bearers', '100x75', 20, 'm')], 'shed'))).toContain('shed');
    expect(otherModel(t, read([item('zz', 'floor.bearers', '100x75', 20, 'm')]))).toContain('None of the parts');
    expect(otherModel(defaultTakeoff(), read([], 'shed'))).toBe('');
  });

  it('offers the old rate for a new size and applies it only when chosen', () => {
    const t = start();
    let state: any = { takeoff: t, categories: [], materials: [], priceDatabase: [] };
    state.categories = addRowsToBoq(state, computeTakeoff(t).summary).categories.map(c => ({ ...c, items: c.items.map(i => (i.takeoffKey === 'su.floor.bearers.100x75' ? { ...i, rate: 30 } : i)) }));
    const u = bring(t, [item('p1', 'floor.bearers', '150x75', 20, 'm'), item('p1', 'floor.joists', '100x50', 40, 'm')]);
    const sum = computeTakeoff(u.t).summary;
    const offers = rateOffers(state, u.d.moved, sum);
    expect(offers).toMatchObject([{ key: 'su.floor.bearers.150x75', rate: 30, oldSize: '100x75' }]);
    const added = addRowsToBoq({ ...state, takeoff: u.t }, sum).categories;
    const find = (cats: any[]) => cats.flatMap(c => c.items).find((i: any) => i.takeoffKey === 'su.floor.bearers.150x75');
    expect(find(added).rate).toBe(0);
    expect(find(applyOldRates(added, offers))).toMatchObject({ rate: 30, overrides: { rate: 30, rateOverridden: true } });
  });
});

describe('new lines, elements and ceiling facts', () => {
  const t = bring(defaultTakeoff(), [
    item('f', 'floor.stirrups', 'M12', 16, 'no'), item('f', 'floor.holddown_bolts', 'M12', 16, 'no'), item('f', 'floor.bolts', 'M12', 40, 'no'),
    item('p', 'post.stirrups', 'M12', 4, 'no'), item('s', 'stair.bolts', 'M10', 8, 'no'), item('h', 'house.verandah_bolts', 'M12', 12, 'no'),
    item('r', 'roof.ties', '30x0.8', 28, 'no'), item('r', 'truss.ties', '30x0.8', 14, 'no'), item('r', 'roof.nails', '75mm', 6.5, 'kg'),
    item('r', 'roof.screws', '65mm', 420, 'no'), item('w', 'wall.screws', '32mm', 300, 'no'),
    item('v', 'bal.rails', '120x38', 9, 'm'), item('v', 'bal.lower_rails', '70x44', 18, 'm', { count: 2 }), item('v', 'stair.bottom_rail', '50x38', 6, 'm'),
    item('v', 'stair.footing', '', 0.3, 'm3'), item('v', 'house.verandah_beams', '190x90', 12, 'm'),
    item('g', 'house.gable_infill', 'Weatherboard', 9, 'm2'), item('r', 'roof.blocking', '90x45', 11, 'm'),
    item('c1', 'ceiling.lining', '', 14, 'm2', { material: 'Plywood', thickness: '4', sheets: 5, room: 'A' }),
    item('c2', 'ceiling.lining', '', 6, 'm2', { material: 'Plywood', thickness: '4', sheets: 3, room: 'B' }),
    item('c1', 'ceiling.battens', '50x38', 30, 'm', { grid: '600x600' }),
  ]).t;
  const sum = computeTakeoff(t).summary;

  it('every new line reaches the summary with its unit', () => {
    for (const r of rows(t)) expect(sum.some(s => s.key === suKey(r)), r.line).toBe(true);
    expect(sum.find(s => s.key.startsWith('su.roof.nails'))).toMatchObject({ unit: 'kg' });
    expect(sum.find(s => s.key.startsWith('su.bal.lower-rails'))!.orderUnit).toBe('lengths');
    expect(sum.find(s => s.key.startsWith('su.stair.footing'))).toMatchObject({ unit: 'm³' });
  });

  it('groups by element, with and without the element in the file', () => {
    const group = (line: string) => sum.find(s => s.key === suKey(rows(t).find(r => r.line === line)!))!.groups!.map(g => g.name);
    expect(group('floor.stirrups')).toEqual(['Footings and stumps']);
    expect(group('bal.rails')).toEqual(['Verandah and stairs']);
    expect(group('house.gable_infill')).toEqual(['Walls']);
    const own = bring(defaultTakeoff(), [item('x', 'floor.joists', '100x50', 4, 'm', {}, { element: 'roof', elementLabel: 'Roof' })]).t;
    expect(computeTakeoff(own).summary[0].groups).toEqual([{ name: 'Roof', net: 4 }]);
  });

  it('shows ceiling thickness, sheets and grid, and they survive a save and a re-import', () => {
    const ceil = (s: TakeoffState) => computeTakeoff(JSON.parse(JSON.stringify(s))).summary.find(r => r.key === 'su.ceiling.lining.plywood')!.detail;
    expect(ceil(t)).toMatchObject({ thickness: ['4'], sheets: 8 });
    expect(sum.find(r => r.key.startsWith('su.ceiling.battens'))!.detail!.grid).toEqual(['600x600']);
    const again = bring(JSON.parse(JSON.stringify(t)), [item('c1', 'ceiling.lining', '', 14, 'm2', { material: 'Plywood', thickness: '6', sheets: 5 })]).t;
    expect(ceil(again)).toMatchObject({ thickness: ['6'], sheets: 5 });
  });
});
