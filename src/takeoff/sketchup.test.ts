/** v6.2 SketchUp import: made-up model, no real data. */
import { describe, it, expect } from 'vitest';
import { parseSuFile, diffImport, applyImport, suKey, SuFileError, suElement } from './sketchup';
import { computeTakeoff } from './engine';
import { defaultTakeoff } from './model';
import { flagMissingPrices, isPriceMissing } from './boq';

const file = (items: any[], extra: any = {}) => JSON.stringify({ format: 'wxp-takeoff', schemaVersion: 1, exportedAt: '2026-12-11T09:30:00+10:00', libraryVersion: '3.5.0', units: 'mm', items, ...extra });
const studs = (pid: string, qty: number, pieces?: number) => ({ key: `${pid}:wall.studs:75x50`, partId: pid, builder: 'wall', trade: 'carpentry', group: 'wall.studs', line: 'wall.studs', description: 'Wall studs 75x50', size: '75x50', qty, unit: 'm', attrs: pieces ? { pieces, lengthMm: 2400 } : {} });
const clad = { key: 'w1:wall.clad:', partId: 'w1', builder: 'wall', trade: 'linings', group: 'wall.clad', description: 'Wall cladding', size: '', qty: 20, unit: 'm2', attrs: { material: 'Weatherboard' } };
const area = { key: 'w1:wall.area:', partId: 'w1', builder: 'wall', trade: 'carpentry', group: 'wall.area', description: 'Wall area', qty: 25, unit: 'm2', attrs: { info: true } };
const sisal = { key: 'r1:roof.sisalation:', partId: 'r1', builder: 'roof', trade: 'roofing', group: 'roof.sisalation', description: 'Sisalation', qty: 80, unit: 'm2', attrs: {} };

describe('SketchUp take-off file', () => {
  it('reads a file and rejects others', () => {
    const f = parseSuFile(file([studs('w1', 24, 10), clad], { views: [{ id: 'plan', file: 'views/plan.png' }] }));
    expect(f.items).toHaveLength(2);
    expect(f.items[0].line).toBe('wall.studs');
    expect(f.views[0].file).toBe('views/plan.png');
    expect(() => parseSuFile('{"format":"other"}')).toThrow(SuFileError);
    expect(() => parseSuFile(file([], { schemaVersion: 2 }))).toThrow(/newer/);
    expect(() => parseSuFile('not json')).toThrow(SuFileError);
  });

  it('adds same line + size from different parts into one summary row, with stock rules', () => {
    const f = parseSuFile(file([studs('w1', 24, 10), studs('w2', 12, 5), clad, area, sisal]));
    const t = applyImport(defaultTakeoff(), diffImport([], f), 'takeoff.wxptakeoff.json', f);
    const sum = computeTakeoff(t).summary;
    const st = sum.find(r => r.key === 'su.wall.studs.75x50')!;
    expect(st.net).toBe(36);
    expect(st.orderUnit).toBe('lengths');
    expect(st.pieceLengths).toBe(15); // 15 pieces of 2.4 m, one 3 m length each
    expect(sum.find(r => r.key === 'su.wall.clad.weatherboard')!.unit).toBe('m²');
    expect(sum.find(r => r.key === 'su.wall.area')!.info).toBe(true);
    expect(sum.find(r => r.key === 'su.roof.sisalation')!.orderUnit).toBe('rolls');
    expect(suKey({ line: 'wall.studs', size: '75x50', material: '', desc: '', key: '' })).toBe('su.wall.studs.75x50');
  });

  it('update keeps hand-added rows and hand-changed quantities, drops parts gone from the model', () => {
    const f1 = parseSuFile(file([studs('w1', 24), studs('w2', 12), clad]));
    let t = applyImport(defaultTakeoff(), diffImport([], f1), 'a', f1);
    t = { ...t, elements: [...t.elements, { id: 'own', kind: 'manual', name: 'Mine', on: true, params: { rows: [] } }] };
    const el = suElement(t)!;
    const rows = el.params.rows.map((r: any) => (r.key === 'w1:wall.studs:75x50' ? { ...r, qty: 30 } : r));
    rows.push({ key: '', line: '', desc: 'Extra blocking', size: '75x50', trade: 'carpentry', unit: 'm', qty: 6, fileQty: 0, part: '', room: '', material: '' });
    t = { ...t, elements: t.elements.map(e => (e.id === el.id ? { ...e, params: { ...e.params, rows } } : e)) };
    const f2 = parseSuFile(file([studs('w1', 26), clad, sisal]));
    const d = diffImport(suElement(t)!.params.rows, f2);
    expect(d.added.map(r => r.key)).toEqual(['r1:roof.sisalation:']);
    expect(d.kept[0].yours).toBe(30);
    expect(d.gone.map(r => r.key)).toEqual(['w2:wall.studs:75x50']);
    const t2 = applyImport(t, d, 'b', f2);
    const r2 = suElement(t2)!.params.rows;
    expect(r2.find((r: any) => r.desc === 'Extra blocking')).toBeTruthy();
    expect(r2.find((r: any) => r.key === 'w1:wall.studs:75x50').qty).toBe(30);
    expect(t2.elements.some(e => e.id === 'own')).toBe(true);
    expect(t2.elements.filter(e => e.kind === 'sketchup')).toHaveLength(1);
  });

  it('flags rows with no price as Price missing and reuses the entry', () => {
    const state: any = { priceDatabase: [], materials: [] };
    const cats: any = [{ id: 'c', label: 'C', items: [
      { id: 'a', takeoffKey: 'su.roof.sisalation', description: 'Sisalation', size: '-', unit: 'rolls', rate: 0, overrides: {} },
      { id: 'b', takeoffKey: 'su.roof.wire', description: 'Sisalation', size: '-', unit: 'rolls', rate: 0, overrides: {} },
      { id: 'c', takeoffKey: 'su.x', description: 'Priced', size: '-', unit: 'no', rate: 5, overrides: {} },
    ] }];
    const r = flagMissingPrices(state, cats);
    expect(r.flagged).toBe(2);
    expect(r.priceDatabase).toHaveLength(1);
    expect(isPriceMissing(r.priceDatabase[0])).toBe(true);
    expect(r.categories[0].items[0].rateSource!.priceEntryId).toBe(r.priceDatabase[0].id);
    expect(isPriceMissing({ ...r.priceDatabase[0], rate: 12 })).toBe(false);
  });
});
