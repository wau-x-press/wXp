/**
 * Excel-style quantity formulas (v3.26).
 * Safe hand-written parser — no eval / Function.
 * Row references are typed as [itemNo] and stored as {id:<itemId>} so they
 * survive renumbering, reordering and moving between categories.
 */
import type { BuildVersion, Category, EstimateItem } from '../types';

export interface RowRef { id: string; no: string; displayNo: string; itemNo: string; description: string; qty: number; category: string; categoryId: string }

type Tok =
  | { t: 'num'; v: number }
  | { t: 'op'; v: string }
  | { t: 'lp' } | { t: 'rp' } | { t: 'comma' }
  | { t: 'fn'; v: string }
  | { t: 'ref'; id: string };

const STORED_REF = /\{id:([^}]+)\}/g;
export const FUNCTIONS = ['SUM', 'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'CEILING', 'FLOOR', 'MIN', 'MAX', 'ABS'];

function tokenize(src: string): Tok[] {
  const s = src.trim().replace(/^=/, '');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const rest = s.slice(i);
    const num = rest.match(/^(\d+\.?\d*|\.\d+)/);
    if (num) { out.push({ t: 'num', v: parseFloat(num[1]) }); i += num[1].length; continue; }
    if (c === '{') {
      const m = rest.match(/^\{id:([^}]+)\}/);
      if (!m) throw new Error('Broken row link');
      out.push({ t: 'ref', id: m[1] }); i += m[0].length; continue;
    }
    if (c === '[') {
      const m = rest.match(/^\[([^\]]*)\]/);
      throw new Error(`Unknown row ${m ? `[${m[1]}]` : '['}`);
    }
    if ('+-*/^%'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === '×') { out.push({ t: 'op', v: '*' }); i++; continue; }
    if (c === '÷') { out.push({ t: 'op', v: '/' }); i++; continue; }
    if (c === '−') { out.push({ t: 'op', v: '-' }); i++; continue; }
    if (c === '(') { out.push({ t: 'lp' }); i++; continue; }
    if (c === ')') { out.push({ t: 'rp' }); i++; continue; }
    if (c === ',' || c === ';') { out.push({ t: 'comma' }); i++; continue; }
    const word = rest.match(/^[A-Za-z]+/);
    if (word) {
      const w = word[0];
      if (w.toLowerCase() === 'x') out.push({ t: 'op', v: '*' });
      else {
        const up = w.toUpperCase();
        if (!FUNCTIONS.includes(up)) throw new Error(`Unknown function ${up}`);
        out.push({ t: 'fn', v: up });
      }
      i += w.length; continue;
    }
    throw new Error(`Unexpected "${c}"`);
  }
  if (out.length === 0) throw new Error('Empty formula');
  return out;
}

function applyFn(name: string, a: number[]): number {
  const need = (n: number) => { if (a.length < n) throw new Error(`${name} needs ${n} value${n > 1 ? 's' : ''}`); };
  const pow = (d: number) => Math.pow(10, Math.trunc(d || 0));
  switch (name) {
    case 'SUM': return a.reduce((s, v) => s + v, 0);
    case 'MIN': need(1); return Math.min(...a);
    case 'MAX': need(1); return Math.max(...a);
    case 'ABS': need(1); return Math.abs(a[0]);
    case 'ROUND': { need(1); const f = pow(a[1]); return Math.sign(a[0]) * Math.round(Math.abs(a[0]) * f) / f; }
    case 'ROUNDUP': { need(1); const f = pow(a[1]); return Math.sign(a[0]) * Math.ceil(Math.abs(a[0]) * f - 1e-9) / f; }
    case 'ROUNDDOWN': { need(1); const f = pow(a[1]); return Math.sign(a[0]) * Math.floor(Math.abs(a[0]) * f + 1e-9) / f; }
    case 'CEILING': { need(1); const st = a[1] ?? 1; return st === 0 ? 0 : Math.ceil(a[0] / st - 1e-9) * st; }
    case 'FLOOR': { need(1); const st = a[1] ?? 1; return st === 0 ? 0 : Math.floor(a[0] / st + 1e-9) * st; }
  }
  throw new Error(`Unknown function ${name}`);
}

class Parser {
  i = 0;
  constructor(private toks: Tok[], private getQty: (id: string) => number | undefined) {}
  peek() { return this.toks[this.i]; }
  isOp(v: string) { const t = this.peek(); return t?.t === 'op' && t.v === v; }
  parse(): number {
    const v = this.expr();
    if (this.i < this.toks.length) throw new Error('Unexpected text at end');
    return v;
  }
  expr(): number {
    let v = this.term();
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.toks[this.i++] as { v: string }).v;
      const r = this.term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  term(): number {
    let v = this.unary();
    while (this.isOp('*') || this.isOp('/')) {
      const op = (this.toks[this.i++] as { v: string }).v;
      const r = this.unary();
      if (op === '/' && r === 0) throw new Error('Divide by zero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  unary(): number {
    if (this.isOp('-')) { this.i++; return -this.unary(); }
    if (this.isOp('+')) { this.i++; return this.unary(); }
    return this.power();
  }
  power(): number {
    const b = this.postfix();
    if (this.isOp('^')) { this.i++; return Math.pow(b, this.unary()); }
    return b;
  }
  postfix(): number {
    let v = this.primary();
    while (this.isOp('%')) { this.i++; v = v / 100; }
    return v;
  }
  primary(): number {
    const t = this.toks[this.i++];
    if (!t) throw new Error('Formula ends too early');
    if (t.t === 'num') return t.v;
    if (t.t === 'ref') {
      const q = this.getQty(t.id);
      if (q === undefined) throw new Error('Linked row was deleted');
      return q;
    }
    if (t.t === 'lp') {
      const v = this.expr();
      if (this.peek()?.t !== 'rp') throw new Error('Missing )');
      this.i++;
      return v;
    }
    if (t.t === 'fn') {
      if (this.peek()?.t !== 'lp') throw new Error(`${t.v} needs brackets`);
      this.i++;
      const args: number[] = [];
      if (this.peek()?.t !== 'rp') {
        args.push(this.expr());
        while (this.peek()?.t === 'comma') { this.i++; args.push(this.expr()); }
      }
      if (this.peek()?.t !== 'rp') throw new Error('Missing )');
      this.i++;
      return applyFn(t.v, args);
    }
    throw new Error('Unexpected symbol');
  }
}

export type EvalResult = { ok: true; value: number } | { ok: false; error: string };

export function evaluate(stored: string, getQty: (id: string) => number | undefined): EvalResult {
  try {
    const v = new Parser(tokenize(stored), getQty).parse();
    if (!isFinite(v)) return { ok: false, error: 'Result is not a number' };
    return { ok: true, value: Math.round(v * 10000) / 10000 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Invalid formula' };
  }
}

const fmt = (n: number) => String(Math.round(n * 10000) / 10000);

/** "3 × 7 + 3 = 24" */
export function working(stored: string, getQty: (id: string) => number | undefined): string {
  try {
    const toks = tokenize(stored);
    const parts = toks.map(t => {
      switch (t.t) {
        case 'num': return fmt(t.v);
        case 'ref': { const q = getQty(t.id); return q === undefined ? '#REF' : fmt(q); }
        case 'op': return t.v === '*' ? '×' : t.v === '/' ? '÷' : t.v;
        case 'lp': return '(';
        case 'rp': return ')';
        case 'comma': return ',';
        case 'fn': return t.v;
      }
    });
    let s = parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')').replace(/ ,/g, ',').replace(/([A-Z]+) \(/g, '$1(').replace(/ %/g, '%');
    const r = evaluate(stored, getQty);
    s += r.ok ? ` = ${fmt(r.value)}` : ` → ${r.error}`;
    return s;
  } catch (e) {
    return e instanceof Error ? e.message : 'Invalid formula';
  }
}

export function refIds(stored: string | undefined): string[] {
  if (!stored) return [];
  return Array.from(stored.matchAll(STORED_REF), m => m[1]);
}

/** [3.2] / [3.2 Window…] → {id:…}. Returns unknown refs it couldn't match. */
export function toStored(text: string, rows: RowRef[]): { stored: string; unknown: string[] } {
  const unknown: string[] = [];
  const stored = text.replace(/\[([^\]]+)\]/g, (whole, inner: string) => {
    const key = inner.trim().split(/\s+/)[0];
    // Enabled rows' live numbers win; a turned-off row's original itemNo is only a fallback
    const row = rows.find(r => r.displayNo === key) || rows.find(r => !r.displayNo && r.itemNo === key) || rows.find(r => r.id === key);
    if (!row) { unknown.push(whole); return whole; }
    return `{id:${row.id}}`;
  });
  return { stored, unknown };
}

/** What goes between [ ] when inserting/editing a link: live number for turned-on rows, id for turned-off rows (never ambiguous) */
export function refKey(r: RowRef): string { return r.displayNo || r.id; }

export function toEditable(stored: string, byId: Map<string, RowRef>): string {
  return stored.replace(STORED_REF, (_, id: string) => { const r = byId.get(id); return r ? `[${refKey(r)}]` : '[#REF]'; });
}

/** Formula as the user sees it, e.g. "=[3.1 Window 4-blade]*7 + 3" */
export function toDisplay(stored: string, byId: Map<string, RowRef>): string {
  return stored.replace(STORED_REF, (_, id: string) => {
    const r = byId.get(id);
    return r ? `[${r.no}${r.description ? ' ' + r.description : ''}]` : '[#REF]';
  });
}

export function isPlainNumber(text: string): number | null {
  const s = text.trim();
  if (s === '') return 0;
  if (/^-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(s) && /\d/.test(s)) return parseFloat(s.replace(/,/g, ''));
  return null;
}

/** True if linking selfId to the refs in `stored` would create a loop */
export function hasCycle(selfId: string, stored: string, formulaOf: (id: string) => string | undefined): boolean {
  const seen = new Set<string>();
  const stack = refIds(stored);
  while (stack.length) {
    const id = stack.pop()!;
    if (id === selfId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...refIds(formulaOf(id)));
  }
  return false;
}

export type QtyInputResult =
  | { kind: 'plain'; qty: number }
  | { kind: 'formula'; qty: number; stored: string }
  | { kind: 'error'; stored: string; error: string };

/** Interpret what the user typed into a Qty cell */
export function parseQtyInput(text: string, rows: RowRef[], selfId: string, formulaOf: (id: string) => string | undefined): QtyInputResult {
  const plain = isPlainNumber(text);
  if (plain !== null) return { kind: 'plain', qty: plain };
  const typed = text.trim();
  const { stored, unknown } = toStored(typed, rows);
  if (unknown.length) return { kind: 'error', stored: typed, error: `Unknown row ${unknown[0]}` };
  if (hasCycle(selfId, stored, formulaOf)) return { kind: 'error', stored, error: 'Circular reference' };
  const qtyOf = new Map(rows.map(r => [r.id, r.qty]));
  const r = evaluate(stored, id => qtyOf.get(id));
  if (!r.ok) return { kind: 'error', stored, error: r.error };
  return { kind: 'formula', qty: r.value, stored };
}

export function buildRows(categories: Category[]): RowRef[] {
  return categories.flatMap(c => c.items.map(it => ({
    id: it.id, no: it.displayNo || it.itemNo, displayNo: it.displayNo || '', itemNo: it.itemNo, description: it.description || '', qty: it.qty, category: c.label, categoryId: c.id,
  })));
}

/** id → number of rows whose formula links to it */
export function dependentsCount(categories: Category[]): Map<string, number> {
  const m = new Map<string, number>();
  categories.forEach(c => c.items.forEach(it => new Set(refIds(it.qtyFormula)).forEach(id => m.set(id, (m.get(id) || 0) + 1))));
  return m;
}

/** Recalculate every formula that (directly or through a chain) depends on the changed rows */
export function recalcDependents(categories: Category[], changedIds: string[]): Category[] {
  const all = categories.flatMap(c => c.items);
  const formulaItems = all.filter(it => it.qtyFormula && !it.qtyFormulaError);
  if (!formulaItems.length) return categories;
  const affected: string[] = [];
  const queue = [...changedIds];
  const seen = new Set(changedIds);
  while (queue.length) {
    const id = queue.shift()!;
    formulaItems.forEach(it => {
      if (!seen.has(it.id) && refIds(it.qtyFormula).includes(id)) { seen.add(it.id); affected.push(it.id); queue.push(it.id); }
    });
  }
  if (!affected.length) return categories;
  const qty = new Map(all.map(it => [it.id, it.qty]));
  const formula = new Map(all.map(it => [it.id, it.qtyFormula]));
  const errors = new Map<string, string>();
  for (let pass = 0; pass <= affected.length; pass++) {
    let changed = false;
    for (const id of affected) {
      const r = evaluate(formula.get(id)!, x => qty.get(x));
      if (r.ok) { errors.delete(id); if (qty.get(id) !== r.value) { qty.set(id, r.value); changed = true; } }
      else errors.set(id, r.error);
    }
    if (!changed) break;
  }
  const hit = new Set(affected);
  return categories.map(c => ({
    ...c,
    items: c.items.map((it: EstimateItem) => {
      if (!hit.has(it.id)) return it;
      const err = errors.get(it.id);
      if (err) return { ...it, qtyFormulaError: err };
      const q = qty.get(it.id)!;
      return { ...it, qty: q, overrides: { ...it.overrides, qty: q } };
    }),
  }));
}

/** When rows are deleted, formulas linking to them freeze to their last value and get a warning */
export function freezeLinksTo(categories: Category[], deletedIds: string[], rowsBefore: RowRef[]): { categories: Category[]; frozen: { no: string; description: string; formula: string }[] } {
  const del = new Set(deletedIds);
  const byId = new Map(rowsBefore.map(r => [r.id, r]));
  const frozen: { no: string; description: string; formula: string }[] = [];
  const cats = categories.map(c => ({
    ...c,
    items: c.items.map(it => {
      if (!refIds(it.qtyFormula).some(id => del.has(id))) return it;
      const formula = toDisplay(it.qtyFormula!, byId);
      frozen.push({ no: it.displayNo || it.itemNo, description: it.description, formula });
      return { ...it, qtyFormula: undefined, qtyFormulaError: undefined, qtyFormulaBroken: formula, overrides: { ...it.overrides, qty: it.qty } };
    }),
  }));
  return { categories: cats, frozen };
}

/**
 * Global pass run by engine.recalculate on every state change (load, restore, bulk delete, templates…):
 * freezes formulas whose linked rows no longer exist, re-evaluates every formula, and refreshes
 * build-version formulas (whose links read base quantities).
 */
export function applyQtyFormulas(categories: Category[], versions: BuildVersion[]): { categories: Category[]; versions: BuildVersion[]; frozen: string[] } {
  const all = categories.flatMap(c => c.items);
  const hasItemF = all.some(it => it.qtyFormula);
  const hasVerF = versions.some(v => v.itemQtyFormulas && Object.keys(v.itemQtyFormulas).length);
  if (!hasItemF && !hasVerF) return { categories, versions, frozen: [] };
  const ids = new Set(all.map(it => it.id));
  const rows = buildRows(categories);
  const byId = new Map(rows.map(r => [r.id, r]));
  const frozen: string[] = [];
  let cats = categories;
  if (hasItemF) {
    const missing = Array.from(new Set(all.flatMap(it => refIds(it.qtyFormula)).filter(id => !ids.has(id))));
    if (missing.length) {
      const res = freezeLinksTo(cats, missing, rows);
      cats = res.categories;
      res.frozen.forEach(f => frozen.push(`${f.no} ${f.description}: ${f.formula}`));
    }
    cats = recalcDependents(cats, Array.from(ids)).map(c => ({
      ...c,
      items: c.items.map(it => it.qtyFormula ? { ...it, total: it.enabled ? it.qty * it.rate : 0 } : it),
    }));
  }
  let vers = versions;
  if (hasVerF) {
    const qtyOf = new Map(cats.flatMap(c => c.items).map(it => [it.id, it.qty]));
    vers = versions.map(v => {
      if (!v.itemQtyFormulas || !Object.keys(v.itemQtyFormulas).length) return v;
      const f = { ...v.itemQtyFormulas };
      const q = { ...v.itemQuantities };
      let changed = false;
      for (const [itemId, formula] of Object.entries(f)) {
        if (!ids.has(itemId) || refIds(formula).some(id => !ids.has(id))) {
          if (ids.has(itemId)) frozen.push(`${v.name} · ${byId.get(itemId)?.no ?? ''}: ${toDisplay(formula, byId)}`);
          delete f[itemId]; changed = true; continue;
        }
        const r = evaluate(formula, id => qtyOf.get(id));
        if (r.ok && q[itemId] !== r.value) { q[itemId] = r.value; changed = true; }
      }
      return changed ? { ...v, itemQuantities: q, itemQtyFormulas: f } : v;
    });
  }
  return { categories: cats, versions: vers, frozen };
}
