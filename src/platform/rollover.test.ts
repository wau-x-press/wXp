import { describe, it, expect, beforeEach } from 'vitest';
import { applyNoteRemovals, applyRemovals, emptyTombstones, idsOf, mergeDatabase, mergeDatabaseFiles, newNotes, mergePrice, setIgnoreDeletionsOnce } from './rollover';
import { toSaveFile } from './saveFile';
import { upgradeBackup, CURRENT_SCHEMA } from './schema';
import { defaultState, restoreFromBackup, mergeTeamData } from '../store';
import { getDefaultVersionHistory } from '../versionHistory';
import { kv } from './kv';

const P = (id: string, rate: number, quoteDate: string, extra: any = {}) => ({ id, description: 'Cement ' + id, size: '40kg', unit: 'bag', rate, supplierName: 'A', quoteRef: 'Q1', quoteDate, keywords: [], aliases: [], ...extra });
const M = (id: string, aliases: string[] = [], pe: string[] = []) => ({ id, name: 'Mat ' + id, group: 'g', unit: 'u', weight: 0, descriptionAliases: aliases.map(l => ({ id: l, label: l, useCount: 0 })), sizeAliases: [], priceEntryIds: pe, defaultSize: '', defaultRate: 0 });
beforeEach(() => { for (const k of kv.keys()) kv.removeItem(k); });

describe('rollover merge', () => {
  it('an OLD file never overrides a newer local price, and its rate is kept in the history', () => {
    const local = { priceDatabase: [P('p1', 40, '2026-11-20')] };
    const old = { priceDatabase: [P('p1', 33.95, '2026-04-22')] };
    const r = mergeDatabase(local, old, emptyTombstones());
    expect(r.priceDatabase).toHaveLength(1);
    expect(r.priceDatabase[0].rate).toBe(40);
    expect(r.priceDatabase[0].priceHistory.map((h: any) => h.rate)).toContain(33.95);
  });
  it('a NEWER file replaces an older local rate and the older rate is kept in the history', () => {
    const m = mergePrice(P('p1', 33.95, '2026-04-22'), P('p1', 40, '2026-11-20'));
    expect(m.rate).toBe(40); expect(m.priceHistory).toEqual([{ rate: 33.95, date: '2026-04-22', supplierName: 'A' }]);
  });
  it('adds what is missing, never removes, and loading the same file twice changes nothing', () => {
    const local = { priceDatabase: [P('p1', 1, '2026-01-01'), P('p2', 2, '2026-01-01')], supplierQuotes: [{ id: 'q1', items: [P('p1', 1, '2026-01-01')] }], materials: [M('m1', ['a'])] };
    const file = { priceDatabase: [P('p3', 3, '2026-01-01')], supplierQuotes: [{ id: 'q2', items: [] }], materials: [M('m2')] };
    const once = mergeDatabase(local, file, emptyTombstones());
    expect(once.priceDatabase.map((x: any) => x.id)).toEqual(['p1', 'p2', 'p3']);
    expect(once.supplierQuotes).toHaveLength(2); expect(once.materials).toHaveLength(2);
    const twice = mergeDatabase(once, file, emptyTombstones());
    expect(JSON.stringify(twice.priceDatabase)).toBe(JSON.stringify(once.priceDatabase));
    expect(twice.report.added).toBe(0);
  });
  it('materials: aliases and price links from both sides are added up', () => {
    const r = mergeDatabase({ materials: [M('m1', ['cement'], ['p1'])] }, { materials: [M('m1', ['Cement', 'portland'], ['p2'])] }, emptyTombstones());
    expect(r.materials[0].descriptionAliases.map((a: any) => a.label)).toEqual(['cement', 'portland']);
    expect(r.materials[0].priceEntryIds).toEqual(['p1', 'p2']);
  });
  it('duplicate ids inside one list are folded into one', () => {
    const r = mergeDatabase({ materials: [M('m1', ['a']), M('m1', ['b'])] }, {}, emptyTombstones());
    expect(r.materials).toHaveLength(1); expect(r.materials[0].descriptionAliases).toHaveLength(2);
  });
});

describe('deletions stay deleted (only you remove things)', () => {
  it('an id you deleted is not brought back by an older file, unless you ask for it', () => {
    const t = emptyTombstones(); t.price['p9'] = '2026-12-01';
    const file = { priceDatabase: [P('p9', 5, '2026-01-01'), P('p10', 6, '2026-01-01')] };
    const r = mergeDatabase({ priceDatabase: [] }, file, t);
    expect(r.priceDatabase.map((x: any) => x.id)).toEqual(['p10']); expect(r.report.skippedDeleted).toBe(1);
    expect(mergeDatabase({ priceDatabase: [] }, file, t, false).priceDatabase).toHaveLength(2);
  });
  it('removal is noticed, coming back (undo / bin restore) clears it', () => {
    const before = idsOf({ priceDatabase: [P('a', 1, ''), P('b', 1, '')] });
    let r = applyRemovals(emptyTombstones(), before, idsOf({ priceDatabase: [P('a', 1, '')] }));
    expect(Object.keys(r.tomb.price)).toEqual(['b']);
    r = applyRemovals(r.tomb, idsOf({ priceDatabase: [P('a', 1, '')] }), idsOf({ priceDatabase: [P('a', 1, ''), P('b', 1, '')] }));
    expect(r.tomb.price).toEqual({});
  });
  it('a sudden mass disappearance (blank or corrupt state) is NOT remembered, so a backup can bring it all back', () => {
    const many = Array.from({ length: 40 }, (_, i) => P('x' + i, 1, ''));
    const r = applyRemovals(emptyTombstones(), idsOf({ priceDatabase: many }), idsOf({ priceDatabase: [] }));
    expect(r.changed).toBe(false); expect(r.tomb.price).toEqual({});
  });
  it('notes: matched by text, deleted notes stay deleted', () => {
    const r = applyNoteRemovals(emptyTombstones(), ['Buy nails', 'Call supplier'], ['Call supplier']);
    expect(Object.keys(r.tomb.note)).toEqual(['buy nails']);
    expect(newNotes([{ text: 'Call supplier' }], [{ text: 'buy  NAILS' }, { text: 'Call supplier' }, { text: 'New one' }], r.tomb.note).map(n => n.text)).toEqual(['New one']);
    // two notes that say the same thing but are separate notes (own ids) are both kept, and only once
    const two = [{ id: 'n1', text: 'Check roof' }, { id: 'n2', text: 'Check roof' }];
    expect(newNotes([], two, {})).toHaveLength(2);
    expect(newNotes(two, two, {})).toHaveLength(0);
  });
});

describe('the database file in the wXp folder only grows', () => {
  it('an empty new app cannot wipe a full folder database', () => {
    const existing = { priceDatabase: [P('p1', 1, '2026-01-01')], supplierQuotes: [{ id: 'q1', items: [] }], materials: [M('m1')], notes: [{ text: 'keep me' }] };
    const out = mergeDatabaseFiles({ priceDatabase: [], supplierQuotes: [], materials: [], notes: [] }, existing);
    expect(out.priceDatabase).toHaveLength(1); expect(out.supplierQuotes).toHaveLength(1); expect(out.materials).toHaveLength(1); expect(out.notes).toHaveLength(1);
  });
  it('but something you deleted is dropped from it', () => {
    const t = emptyTombstones(); t.price['p1'] = '2026-12-01';
    expect(mergeDatabaseFiles({ priceDatabase: [], tombstones: t }, { priceDatabase: [P('p1', 1, '')] }).priceDatabase).toHaveLength(0);
  });
});

describe('save file format', () => {
  const old = () => ({
    version: 'v3a', exportedAt: 'x', session: { project: { name: 'P' }, priceDatabase: [P('p1', 1, '')], supplierQuotes: [], materials: [M('m1')], versionHistory: [{ id: 'vh_export_1' }], changeLog: [{ x: 1 }], categories: [] },
    projects: [{ id: 'proj_1', state: { priceDatabase: [P('p1', 1, '')], materials: [M('m1')], versionHistory: [1], changeLog: [1], categories: [] } }],
    priceDatabase: [P('p1', 1, '')], supplierQuotes: [], materials: [M('m1'), M('m1', ['dup'])], notes: [], errorLog: [{ e: 1 }], ideaStates: {}, searchHistory: ['a'], calculator: {},
  });
  it('stores the database once, leaves out app-owned parts, folds duplicate ids', () => {
    const f: any = toSaveFile(old());
    expect(f.kind).toBe('wxp-save'); expect(f.materials).toHaveLength(1);
    for (const k of ['priceDatabase', 'supplierQuotes', 'materials', 'versionHistory', 'changeLog']) expect(f.session[k]).toBeUndefined();
    expect(f.projects[0].state.priceDatabase).toBeUndefined(); expect(f.projects[0].state.versionHistory).toBeUndefined();
    expect(f.errorLog).toBeUndefined(); expect(f.searchHistory).toBeUndefined();
    expect(f.session.project.name).toBe('P'); expect(f.projects[0].state.categories).toEqual([]);
    expect(JSON.stringify(toSaveFile(f))).toBe(JSON.stringify(f)); // idempotent
  });
  it('old (schema 1) files are upgraded to the save format when opened', () => {
    const u = upgradeBackup(old() as any);
    expect(u.from).toBe(1); expect(u.to).toBe(CURRENT_SCHEMA); expect(u.data.kind).toBe('wxp-save'); expect(u.data.priceDatabase).toHaveLength(1);
  });
});

describe('restoring a file', () => {
  it("never touches the app's own history or undo log, keeps your current work, and adds to the database", () => {
    const local: any = defaultState();
    local.project.name = 'Current job'; local.changeLog = [{ id: 'mine' }];
    local.versionHistory = [{ id: 'vh_export_local', version: '9', title: 'my export' }];
    local.priceDatabase = [P('p1', 40, '2026-11-20')];
    const file: any = upgradeBackup({ version: 'v3a', session: { ...defaultState(), project: { name: 'Old job' }, versionHistory: [{ id: 'zite_old', version: '1.0', title: 'Zite' }], changeLog: [{ id: 'zite' }], priceDatabase: [P('p1', 33, '2026-04-22'), P('p2', 5, '2026-04-22')], materials: [] }, projects: [] } as any).data;
    const r = restoreFromBackup(file, local);
    expect(r.state.project.name).toBe('Old job');
    expect(r.state.changeLog).toEqual([{ id: 'mine' }]);
    const ids = r.state.versionHistory.map((e: any) => e.id);
    expect(ids).toContain('vh_export_local'); expect(ids).not.toContain('zite_old');
    // v6.0: the built-in history is loaded only when Version History opens; it is never stored in state
    expect(ids.some((id: string) => /^vh_\d+$/.test(id))).toBe(false);
    expect(r.state.priceDatabase.find((p: any) => p.id === 'p1')?.rate).toBe(40);
    expect(r.state.priceDatabase.map((p: any) => p.id).sort()).toEqual(['p1', 'p2']);
    expect(JSON.parse(kv.getItem('wxp_projects_v3a') || '[]').some((p: any) => /Current job/.test(p.projectName))).toBe(true); // current work kept
  });
  it('"bring back things I deleted" lets a restore re-add them', () => {
    const t = emptyTombstones(); t.price['p2'] = '2026-12-01'; kv.setItem('wxp_tombstones_v1', JSON.stringify(t));
    const base: any = defaultState();
    expect(mergeTeamData(base, { priceDatabase: [P('p2', 1, '')] }).priceDatabase).toHaveLength(0);
    setIgnoreDeletionsOnce(true);
    expect(mergeTeamData(base, { priceDatabase: [P('p2', 1, '')] }).priceDatabase).toHaveLength(1);
  });
});

describe('slimming an old file never loses database records', () => {
  it('a price or material that only lived inside a project copy is kept', () => {
    const f: any = toSaveFile({ session: {}, priceDatabase: [P('p1', 1, '2026-01-01')], materials: [], projects: [{ id: 'x', state: { priceDatabase: [P('p1', 1, '2026-01-01'), P('only-in-project', 2, '2026-01-01')], materials: [M('m-proj')] } }] });
    expect(f.priceDatabase.map((p: any) => p.id)).toEqual(['p1', 'only-in-project']);
    expect(f.materials.map((m: any) => m.id)).toEqual(['m-proj']);
    expect(f.projects[0].state.priceDatabase).toBeUndefined();
  });
});

describe('exporting from the app writes a save file', () => {
  it('Export JSON = projects + database once + deletion marks, without app history', async () => {
    const { exportAllData } = await import('../store');
    const s: any = defaultState(); s.priceDatabase = [P('p1', 1, '2026-01-01')]; s.versionHistory = getDefaultVersionHistory(); s.changeLog = [{ id: 'c' }];
    const f: any = await exportAllData(s);
    expect(f.kind).toBe('wxp-save'); expect(f.schemaVersion).toBe(CURRENT_SCHEMA);
    expect(f.priceDatabase).toHaveLength(1); expect(f.tombstones).toBeTruthy();
    expect(f.session.versionHistory).toBeUndefined(); expect(f.session.changeLog).toBeUndefined(); expect(f.session.priceDatabase).toBeUndefined();
  });
});

describe('save file and the device layout', () => {
  it('never stores the computer/phone layout', () => {
    const out = toSaveFile({ session: { viewMode: 'desktop', project: { name: 'Test' } }, projects: [{ id: 'p1', state: { viewMode: 'mobile' } }] });
    expect(out.session.viewMode).toBeUndefined();
    expect(out.projects[0].state.viewMode).toBeUndefined();
    expect(out.session.project.name).toBe('Test');
  });
});
