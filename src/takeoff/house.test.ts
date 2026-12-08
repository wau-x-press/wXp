// v6.0 estimator check: a made-up timber house on stumps (12 × 8 m, verandah 8 × 2.4 m) runs from
// the rough estimate through the take-off and into the BOQ. Made-up numbers only (public repo).
import { describe, it, expect } from 'vitest';
import { buildRoughModel, ROUGH_DEFAULTS } from './rough';
import { computeTakeoff } from './engine';
import { normalizeTakeoff } from './model';
import { addRowsToBoq } from './boq';
import { defaultState } from '../store';

const house = () => normalizeTakeoff({ elements: buildRoughModel({ ...ROUGH_DEFAULTS, L: 12, W: 8, verandahL: 8, verandahW: 2.4 }) } as any);

describe('made-up house, rough estimate → take-off → BOQ', () => {
  const t = house();
  const r = computeTakeoff(t);
  it('every element works out, with no errors and no impossible quantities', () => {
    expect(r.errors).toEqual([]);
    for (const s of r.summary) {
      expect(Number.isFinite(s.net) && Number.isFinite(s.order)).toBe(true);
      expect(s.net).toBeGreaterThanOrEqual(0);
      expect(s.order).toBeGreaterThanOrEqual(0);
    }
    const kinds = new Set(t.elements.map(e => e.kind));
    for (const k of ['stumps', 'floorFrame', 'stairs', 'walls', 'openings', 'roof', 'deck', 'plumbing', 'electrical', 'painting', 'cleanup']) expect(kinds.has(k)).toBe(true);
  });
  it('pieces that are never joined order one stock length each (stumps, posts)', () => {
    const row = (d: string) => r.summary.find(s => s.desc === d)!;
    const stumps = row('Stumps');
    // 1.8 m stumps from 2 m lengths: one length per stump, never total metres ÷ 2
    expect(stumps.order).toBe(Math.round(stumps.net / 1.8));
    // Studs keep the v26f sheet method (wall ÷ spacing × height − openings, in metres)
    const studs = row('Wall studs');
    expect(studs.order).toBe(Math.ceil(studs.gross / 3 - 1e-9));
    expect(row('Verandah posts').order).toBeGreaterThanOrEqual(4);
  });
  it('“Add all to BOQ” puts every row into a BOQ category once, linked to the take-off', () => {
    const s: any = { ...defaultState(), takeoff: t };
    const rows = r.summary.filter(x => !x.info);
    const first = addRowsToBoq(s, rows);
    expect(first.added).toBe(rows.length);
    const items = first.categories.flatMap(c => c.items);
    expect(items.filter(i => i.takeoffKey).length).toBe(rows.length);
    expect(items.every(i => i.qty >= 0 && i.unit)).toBe(true);
    // Adding again never doubles up
    const again = addRowsToBoq({ ...s, categories: first.categories }, rows);
    expect(again.added).toBe(0);
  });
});

// v6.0.1: a made-up high-set timber house with the finishes a typical PNG kit home uses: 19 mm ply
// floor, 7 mm ply linings, shiplap cladding, hip roof + verandah roof, two stairs, laminate floors,
// tiled wet areas and a small slab under the house. Made-up numbers only (public repo).
describe('made-up high-set house with kit-home finishes', () => {
  const base = buildRoughModel({ ...ROUGH_DEFAULTS, L: 11, W: 9, verandahL: 7, verandahW: 3, roof: 'Hip', stumpH: 2.4 } as any);
  const set = (kind: string, p: Record<string, any>) => base.filter(e => e.kind === kind).forEach(e => { e.params = { ...e.params, ...p }; });
  set('floorFrame', { floor: 'Plywood 19 mm' });
  set('walls', { lining: 'Plywood 7 mm', cladding: 'Shiplap (TGVJ)' });
  base.filter(e => e.kind === 'roof' && e.params.type !== 'Verandah').forEach(e => { e.params = { ...e.params, ceilSheet: 'Plywood 7 mm' }; });
  const stairs = base.find(e => e.kind === 'stairs')!;
  base.push({ ...stairs, id: 'te_back_stairs', name: 'Back stairs', params: { ...stairs.params } });
  base.push({ id: 'te_rooms', kind: 'rooms', name: 'Rooms', on: true, params: { rows: [
    { name: 'Living', L: 5, W: 4, H: 2.4, floor: 'Laminate (clip-lock)', wet: false, tileH: 0, ceiling: 'From roof', paint: true },
    { name: 'Bedroom', L: 3.2, W: 3, H: 2.4, floor: 'Laminate (clip-lock)', wet: false, tileH: 0, ceiling: 'From roof', paint: true },
    { name: 'Bathroom', L: 2.4, W: 1.8, H: 2.4, floor: 'Ceramic tiles', wet: true, tileH: 1.8, ceiling: 'From roof', paint: true },
  ] } });
  const t = normalizeTakeoff({ elements: base } as any);
  const r = computeTakeoff(t);
  const has = (d: string) => r.summary.some(s => s.desc.includes(d) && s.order > 0);
  it('works out with no errors', () => { expect(r.errors).toEqual([]); });
  it('uses the chosen finishes', () => {
    for (const d of ['Structural flooring Plywood 19 mm', 'Wall lining Plywood 7 mm', 'Shiplap (TGVJ) cladding', 'Ceiling lining Plywood 7 mm',
      'Laminated clip-lock flooring', 'Flooring underlay', 'Ceramic tiles', 'Waterproofing to wet areas', 'Hip rafters']) expect(has(d), d).toBe(true);
  });
  it('both stairs are counted', () => {
    expect(t.elements.filter(e => e.kind === 'stairs').length).toBe(2);
  });
});
