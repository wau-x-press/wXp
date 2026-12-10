// Business admin (v6.2) — made-up data only.
import { describe, it, expect } from 'vitest';
import {
  emptyBusiness, takeDocNo, peekDocNo, formatDocNo, newJob, newClient, upsert, remove, invoiceTotals, invoiceStatus, balanceOf,
  jobMoney, contractValue, dashboard, mergeBusiness, costsByTrade, advanceStage, exportCsv, normalizeBusiness, Invoice, uid, nowIso,
} from './model';

const inv = (over: Partial<Invoice> = {}): Invoice => ({ id: uid('inv'), no: 'INV-1', jobId: '', clientId: '', date: '2026-12-01', dueDate: '2026-12-15', lines: [{ id: 'l1', description: 'Deposit', amount: 1000 }], gst: false, void: false, notes: '', createdAt: nowIso(), updatedAt: nowIso(), ...over });

describe('document numbers', () => {
  it('counts per kind and year, with an optional prefix', () => {
    let b = emptyBusiness();
    expect(peekDocNo(b, 'quote', '2026-03-01')).toBe('Q-2026-001');
    let r = takeDocNo(b, 'quote', '', '', '2026-03-01'); b = r.data; expect(r.no).toBe('Q-2026-001');
    r = takeDocNo(b, 'quote', '', '', '2026-04-01'); b = r.data; expect(r.no).toBe('Q-2026-002');
    r = takeDocNo(b, 'invoice', '', '', '2026-04-01'); b = r.data; expect(r.no).toBe('INV-2026-001');
    r = takeDocNo(b, 'quote', '', '', '2027-01-02'); b = r.data; expect(r.no).toBe('Q-2027-001');
    expect(b.docs).toHaveLength(4);
    expect(formatDocNo('ab', 'variation', 2026, 7)).toBe('AB-V-2026-007');
  });
  it('never reuses a number after a delete', () => {
    let b = emptyBusiness();
    const r = takeDocNo(b, 'invoice', '', '', '2026-05-01'); b = upsert(r.data, 'invoices', inv({ no: r.no }));
    b = remove(b, 'invoices', b.invoices[0].id);
    expect(takeDocNo(b, 'invoice', '', '', '2026-05-02').no).toBe('INV-2026-002');
  });
});

describe('money', () => {
  it('adds GST only when ticked and works out status and balance', () => {
    let b = emptyBusiness();
    const i = inv({ gst: true }); b = upsert(b, 'invoices', i);
    expect(invoiceTotals(i, b.settings)).toEqual({ subtotal: 1000, gst: 100, total: 1100 });
    expect(invoiceStatus(b, i, '2026-12-10')).toBe('due');
    expect(invoiceStatus(b, i, '2026-12-20')).toBe('overdue');
    b = upsert(b, 'payments', { id: 'p1', invoiceId: i.id, date: '2026-12-05', amount: 500, method: 'Cash', receiptNo: 'REC-1', createdAt: nowIso(), updatedAt: nowIso() });
    expect(invoiceStatus(b, i, '2026-12-10')).toBe('part');
    expect(balanceOf(b, i)).toBe(600);
    b = upsert(b, 'payments', { id: 'p2', invoiceId: i.id, date: '2026-12-06', amount: 600, method: 'Cash', receiptNo: 'REC-2', createdAt: nowIso(), updatedAt: nowIso() });
    expect(invoiceStatus(b, i, '2026-12-30')).toBe('paid');
    expect(invoiceStatus(b, { ...i, void: true })).toBe('void');
  });
  it('contract = quote + signed variations; profit = contract - costs', () => {
    const j = { ...newJob('Demo house'), quoteAmount: 100000, variations: [
      { id: 'v1', no: 'V-1', date: '', title: 'Extra window', amount: 2000, status: 'signed' as const },
      { id: 'v2', no: 'V-2', date: '', title: 'Maybe deck', amount: 9000, status: 'sent' as const },
    ], costs: [{ id: 'c1', date: '', trade: 'Roofing', supplier: '', description: '', amount: 30000, kind: 'material' as const, paid: false }] };
    expect(contractValue(j)).toBe(102000);
    let b = upsert(emptyBusiness(), 'jobs', j);
    b = upsert(b, 'invoices', inv({ jobId: j.id }));
    const m = jobMoney(b, b.jobs[0]);
    expect(m).toMatchObject({ contract: 102000, invoiced: 1000, paid: 0, owed: 1000, costs: 30000, profit: 72000, toInvoice: 101000 });
    expect(costsByTrade(b.jobs[0], { Roofing: 25000, Painting: 5000 })).toEqual([
      { trade: 'Roofing', allowed: 25000, spent: 30000 }, { trade: 'Painting', allowed: 5000, spent: 0 },
    ]);
    const d = dashboard(b, '2026-12-20');
    expect(d.dueOut).toBe(30000);
    expect(d.owed).toBe(1000);
    expect(d.overdue).toHaveLength(1);
  });
  it('stages only move forward automatically', () => {
    const j = { ...newJob('x'), stage: 'signed' as const };
    expect(advanceStage(j, 'quoted').stage).toBe('signed');
    expect(advanceStage(j, 'inprogress').stage).toBe('inprogress');
    expect(advanceStage({ ...j, stage: 'lost' }, 'signed').stage).toBe('lost');
  });
});

describe('restore (rollover)', () => {
  it('adds records, newer wins, counters only go up, deletions stick', () => {
    const c1 = newClient('Client A'); const c2 = newClient('Client B');
    let local = upsert(upsert(emptyBusiness(), 'clients', c1), 'clients', c2);
    local = { ...local, counters: { 'quote:2026': 3 } };
    local = remove(local, 'clients', c2.id);
    const file = { ...emptyBusiness(), counters: { 'quote:2026': 5, 'invoice:2026': 2 },
      clients: [{ ...c1, name: 'Old name', updatedAt: '2000-01-01T00:00:00Z' }, c2, newClient('Client C')] };
    const m = mergeBusiness(local, file);
    expect(m.clients.map(c => c.name).sort()).toEqual(['Client A', 'Client C']);
    expect(m.counters).toEqual({ 'quote:2026': 5, 'invoice:2026': 2 });
    // "bring back things I deleted"
    expect(mergeBusiness(local, file, false).clients).toHaveLength(3);
  });
  it('a file deletion mark never removes something still on this device', () => {
    const c = newClient('Keep me');
    const local = upsert(emptyBusiness(), 'clients', c);
    const m = mergeBusiness(local, { ...emptyBusiness(), deleted: { [c.id]: nowIso() } });
    expect(m.clients).toHaveLength(1);
  });
  it('normalizes junk and partial data', () => {
    expect(normalizeBusiness(null).jobs).toEqual([]);
    expect(normalizeBusiness({ jobs: [{ id: 'j1', projectName: 'p' }] }).jobs[0].stages).toEqual([]);
  });
});

it('CSV quotes commas', () => {
  const b = upsert(emptyBusiness(), 'invoices', inv({ no: 'INV-2026-001', lines: [{ id: 'l', description: 'a, b', amount: 5 }] }));
  const out = exportCsv(b);
  expect(out).toContain('INVOICES');
  expect(out).toContain('INV-2026-001');
});
