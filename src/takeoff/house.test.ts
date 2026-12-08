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
