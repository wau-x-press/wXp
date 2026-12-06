import { describe, it, expect } from 'vitest';
import { matchDrawingFiles, drawingNamePart } from './drawingFiles';
import { parsePageRule, planCuts } from './pdf/renderHtml';

const REGISTER = [
  ['A01', 'FLOOR PLAN w/ Ref. to EXISTING BUILDING'], ['A02', 'FOOTING PLAN'], ['A03', 'FLOOR PLAN'], ['A04', 'ELEVATIONS & Reference'],
  ['A05', 'ELEVATIONS'], ['A06', 'SECTION A-A'], ['A07', 'SECTION B-B'], ['A08', 'ROOF FRAMING PLAN'], ['A09', 'TRUSS DETAILS'],
  ['A10', 'ROOF PLAN'], ['A11', 'DOOR & WINDOW SCHEDULE'],
].map(([number, title]) => ({ id: number, number, title }));
const P = 'Sample Project 14 - FINAL (PRINT) - v2026-A3 - ';
const FILES = ['TRUSS DETAILS', 'DOOR & WINDOW', 'ELEVATIONS & Ref', 'ELEVATIONS', 'FLOOR PLAN w REF', 'FLOOR PLAN', 'FOOTING PLAN', 'ROOF FRAMING PLAN', 'ROOF PLAN', 'SSECTION A-A', 'SSECTION B-B'].map(n => ({ name: `${P}${n}.pdf` }));

describe('drawing file matching', () => {
  it('takes the description after the last " - "', () => expect(drawingNamePart(`${P}ROOF PLAN.pdf`)).toBe('ROOF PLAN'));
  it('matches all 11 of the real Sample Project files to the right register rows', () => {
    const m = matchDrawingFiles(REGISTER, FILES);
    const name = (id: string) => FILES[m[id]].name.replace(P, '').replace('.pdf', '');
    expect(Object.keys(m)).toHaveLength(11);
    expect(name('A01')).toBe('FLOOR PLAN w REF'); expect(name('A03')).toBe('FLOOR PLAN');
    expect(name('A04')).toBe('ELEVATIONS & Ref'); expect(name('A05')).toBe('ELEVATIONS');
    expect(name('A06')).toBe('SSECTION A-A'); expect(name('A07')).toBe('SSECTION B-B');
    expect(name('A08')).toBe('ROOF FRAMING PLAN'); expect(name('A10')).toBe('ROOF PLAN');
    expect(name('A11')).toBe('DOOR & WINDOW'); expect(name('A09')).toBe('TRUSS DETAILS'); expect(name('A02')).toBe('FOOTING PLAN');
  });
  it('a sheet number in the file name wins, and a file is never used twice', () => {
    const m = matchDrawingFiles([{ id: 'x', number: 'A05', title: 'Something else' }, { id: 'y', number: 'A06', title: 'Other' }], [{ name: 'A05 - plan.pdf' }, { name: 'random.pdf' }]);
    expect(m).toEqual({ x: 0 });
  });
});

describe('HTML to PDF planning', () => {
  it('reads @page size and margins', () => {
    const b = parsePageRule('<style>@page{size:420mm 297mm;margin:10mm 8mm 10mm 15mm;}</style>');
    expect(b).toMatchObject({ w: 420, h: 297, mt: 10, mr: 8, mb: 10, ml: 15 });
    expect(parsePageRule('<style>@page { size: A3; margin: 0 }</style>')).toMatchObject({ w: 297, h: 420 });
    expect(parsePageRule('<p>none</p>')).toMatchObject({ w: 210, h: 297 });
  });
  it('cuts a long flow into pages without splitting a row, and honours page-break markers', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ top: i * 50, bottom: i * 50 + 50 })); // 2000px of 50px rows
    const cuts = planCuts(2000, 975, [], rows);
    expect(cuts[0]).toBe(0);
    cuts.slice(1).forEach(c => expect(rows.some(r => r.top < c - 1 && r.bottom > c + 1)).toBe(false)); // no cut inside a row
    expect(cuts[1]).toBe(950);
    expect(planCuts(500, 975, [200], [])).toEqual([0, 200]);
  });
});

import { mergeTeamData } from '../store';
describe('database merge on import', () => {
  it('never rolls back or removes your quotes: current wins, missing items are filled in', () => {
    const base: any = { priceDatabase: [{ id: 'p1', price: 10 }, { id: 'p2', price: 20 }], supplierQuotes: [{ id: 'q1' }], materials: [{ id: 'm1', name: 'new name' }] };
    const old = { priceDatabase: [{ id: 'p1', price: 5 }, { id: 'p3', price: 7 }], supplierQuotes: [], materials: [{ id: 'm1', name: 'old name' }, { id: 'm2', name: 'x' }] };
    const m = mergeTeamData(base, old);
    expect(m.priceDatabase.find((x: any) => x.id === 'p1').price).toBe(10);
    expect(m.priceDatabase.map((x: any) => x.id).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(m.supplierQuotes).toHaveLength(1);
    expect(m.materials.find((x: any) => x.id === 'm1').name).toBe('new name');
    expect(m.materials).toHaveLength(2);
  });
});
