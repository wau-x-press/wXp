/**
 * v6.1 Project Check (test note 23): rules that look over the Take-Off and the BOQ for things to fix
 * before the estimate goes out, plus a plain-text review pack any reviewer (or AI) can read.
 * Runs offline, inside the app. Never stores anything outside the project.
 */
import type { AppState } from '../types';
import { TakeoffResult } from './engine';
import { kindById, num, wallOf, findRef } from './kinds';
import { SumRow, TakeoffState, TRADES, tradeLabel } from './model';
import { linkedItems } from './boq';

export type CheckLevel = 'error' | 'warn' | 'info';
export interface CheckIssue {
  id: string;
  level: CheckLevel;
  area: 'Take-Off' | 'BOQ' | 'Links';
  text: string;
  /** Jump to this element (Take-Off step 2). */
  elementId?: string;
  /** Or to this Take-Off step. */
  tab?: 'summary' | 'settings';
  /** A BOQ row linked to a take-off item that no longer exists (can be re-linked). */
  orphanItemId?: string;
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();

export function runChecks(state: AppState, t: TakeoffState, res: TakeoffResult): CheckIssue[] {
  const out: CheckIssue[] = [];
  const add = (i: Omit<CheckIssue, 'id'>) => out.push({ id: `${i.area}:${out.length}`, ...i });
  const els = t.elements;
  const on = els.filter(e => e.on !== false);

  /* ---- Take-Off */
  for (const e of res.errors) add({ level: 'error', area: 'Take-Off', text: `${els.find(x => x.id === e.elementId)?.name ?? 'An element'} could not be worked out: ${e.message}`, elementId: e.elementId });
  for (const k of new Set(on.map(e => e.kind))) {
    const kd = kindById(k);
    const same = on.filter(e => e.kind === k);
    if (kd?.single && same.length > 1) add({ level: 'error', area: 'Take-Off', text: `${same.length} ${kd.label} elements are switched on. Each one counts every wall, ceiling and trim, so the paint is counted ${same.length} times. Switch off or delete the extra ones.`, elementId: same[1].id });
  }
  for (const e of on) {
    const kd = kindById(e.kind);
    if (!kd) { add({ level: 'error', area: 'Take-Off', text: `${e.name}: unknown element type "${e.kind}".`, elementId: e.id }); continue; }
    if (!(res.byElement[e.id] || []).length && !res.errors.some(x => x.elementId === e.id)) add({ level: 'warn', area: 'Take-Off', text: `${e.name} gives no quantities yet: check its sizes and counts.`, elementId: e.id });
    const p = e.params || {};
    if (e.kind === 'openings') {
      for (const r of (p.rows || []) as any[]) {
        const label = r.label || (r.type === 'window' ? 'window' : 'door');
        if (!(num(r.n, 1) > 0) || !(num(r.w) > 0) || !(num(r.h) > 0)) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: ${label} has no width, height or number, so it is left out.`, elementId: e.id });
        const w = wallOf(on, p, String(r.wall || ''));
        if (!w) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: ${label} is not in any wall (no Walls or Blockwork element is on), so nothing is deducted for it.`, elementId: e.id });
        else if (r.wall && !findRef(on, r.wall, ['walls', 'blockwork'])) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: ${label} picks a wall that is off or deleted; it goes into ${w.name} instead.`, elementId: e.id });
      }
      if (p.walls && !findRef(on, p.walls, ['walls', 'blockwork'])) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: the wall picked for this schedule is off or deleted; openings go into the first wall instead.`, elementId: e.id });
    }
    if (e.kind === 'edgeBeam' && p.slab && !findRef(on, p.slab, ['slab'])) add({ level: 'warn', area: 'Take-Off', text: `${e.name} follows a slab that is off or deleted, so it uses the typed length (${fmt(num(p.L))} m).`, elementId: e.id });
    if (e.kind === 'stairs') {
      const F = Math.max(1, Math.round(num(p.flights, 1))), riseF = num(p.rise) / F, risers = Math.max(1, Math.ceil(riseF / num(p.maxRiser, 0.18) - 1e-9));
      const R = riseF / risers * 1000, G = num(p.going, 0.25) * 1000;
      if (num(p.rise) > 0 && (R > 190 || R < 115)) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: risers come out at ${Math.round(R)} mm. Comfortable and usual limits are 115–190 mm: change the max riser.`, elementId: e.id });
      if (G < 240 || G > 355) add({ level: 'warn', area: 'Take-Off', text: `${e.name}: a going of ${Math.round(G)} mm is outside the usual 240–355 mm.`, elementId: e.id });
      else if (num(p.rise) > 0 && (2 * R + G < 550 || 2 * R + G > 700)) add({ level: 'info', area: 'Take-Off', text: `${e.name}: 2 × riser + going = ${Math.round(2 * R + G)} mm (usual 550–700 mm). The stairs may feel steep or long.`, elementId: e.id });
      if (num(p.rise) > 3.6 && F === 1) add({ level: 'info', area: 'Take-Off', text: `${e.name}: a ${fmt(num(p.rise))} m rise in one flight is long. Think about a landing (Flights = 2).`, elementId: e.id });
    }
    if (e.kind === 'stumps') for (const g of (p.groups || []) as any[]) {
      if (Math.max(num(g.H), num(g.H2)) > 3 && !g.brace) add({ level: 'info', area: 'Take-Off', text: `${e.name}: ${g.name || 'a group'} has stumps over 3 m. Tall stumps usually need sub-floor bracing (More options → Sub-floor bracing).`, elementId: e.id });
    }
  }
  const used = new Set(res.summary.filter(r => !r.info && !r.cons).map(r => r.trade));
  for (const tr of TRADES) if (used.has(tr.id) && !['prelims', 'cleanup', 'site', 'excav', 'joinery', 'steel'].includes(tr.id) && !(t.settings.waste[tr.id] ?? 0)) add({ level: 'info', area: 'Take-Off', text: `Waste for ${tr.label} is 0 %. Fine for an exact count; most jobs allow some.`, tab: 'settings' });
  const offEls = els.filter(e => e.on === false);
  if (offEls.length) add({ level: 'info', area: 'Take-Off', text: `${offEls.length} element${offEls.length > 1 ? 's are' : ' is'} switched off and not counted: ${offEls.map(e => e.name).join(', ')}.`, elementId: offEls[0].id });

  /* ---- Links between the Take-Off and the BOQ */
  const links = linkedItems(state);
  const keys = new Set(res.summary.map(r => r.key));
  const notIn = res.summary.filter(r => !r.info && r.order > 0 && !links.has(r.key));
  if (t.elements.length && notIn.length) add({ level: 'warn', area: 'Links', text: `${notIn.length} take-off item${notIn.length > 1 ? 's are' : ' is'} not in the BOQ yet (e.g. ${notIn.slice(0, 3).map(r => r.desc).join(', ')}).`, tab: 'summary' });
  for (const c of state.categories) for (const it of c.items) {
    if (!it.takeoffKey) continue;
    if (!keys.has(it.takeoffKey) && t.elements.length) add({ level: 'error', area: 'Links', text: `BOQ row "${it.description}" (${c.label}) follows a take-off item that no longer exists, so its quantity is 0. Re-link it below or unlink it.`, orphanItemId: it.id });
    else if (it.overrides?.qty !== undefined) add({ level: 'info', area: 'Links', text: `BOQ row "${it.description}" has its quantity typed over, so it no longer follows the take-off.` });
  }

  /* ---- BOQ */
  const items = state.categories.flatMap(c => c.items.map(it => ({ it, c })));
  const enabled = items.filter(({ it }) => (it.overrides?.enabled ?? it.enabled) !== false);
  const unpriced = enabled.filter(({ it }) => !((it.overrides?.rate ?? it.rate) > 0) && (it.qty || 0) > 0);
  if (unpriced.length) add({ level: 'warn', area: 'BOQ', text: `${unpriced.length} BOQ row${unpriced.length > 1 ? 's have' : ' has'} no rate: ${unpriced.slice(0, 6).map(x => x.it.description).join(', ')}${unpriced.length > 6 ? '…' : ''}.` });
  const zero = enabled.filter(({ it }) => !((it.overrides?.qty ?? it.qty) > 0) && it.description && !/^custom item$/i.test(it.description));
  if (zero.length) add({ level: 'warn', area: 'BOQ', text: `${zero.length} BOQ row${zero.length > 1 ? 's have' : ' has'} no quantity: ${zero.slice(0, 6).map(x => x.it.description).join(', ')}${zero.length > 6 ? '…' : ''}.` });
  const seen = new Map<string, number>();
  for (const { it, c } of enabled) { const k = `${c.id}|${(it.description || '').trim().toLowerCase()}|${(it.size || '').trim().toLowerCase()}`; if (it.description) seen.set(k, (seen.get(k) || 0) + 1); }
  const dups = Array.from(seen.entries()).filter(([, n]) => n > 1);
  if (dups.length) add({ level: 'warn', area: 'BOQ', text: `${dups.length} BOQ item${dups.length > 1 ? 's appear' : ' appears'} twice in the same category: ${dups.slice(0, 5).map(([k]) => k.split('|')[1]).join(', ')}. Check they are not counted twice.` });
  const badTotal = enabled.filter(({ it }) => Number.isFinite(it.total) && Math.abs((it.total || 0) - (it.qty || 0) * (it.rate || 0)) > 0.01);
  if (badTotal.length) add({ level: 'warn', area: 'BOQ', text: `${badTotal.length} BOQ row total${badTotal.length > 1 ? 's do' : ' does'} not equal quantity × rate: ${badTotal.slice(0, 4).map(x => x.it.description).join(', ')}.` });
  return out;
}

/** Best guess for a summary row an orphaned BOQ row could follow now (same description first). */
export function guessRelink(desc: string, summary: SumRow[]): SumRow | undefined {
  const d = desc.trim().toLowerCase();
  const pool = summary.filter(r => !r.info);
  return pool.find(r => r.desc.toLowerCase() === d) || pool.find(r => r.desc.toLowerCase().includes(d) || d.includes(r.desc.toLowerCase()));
}

/**
 * Review pack: one plain-text summary of the project (take-off inputs, summary, BOQ and the check
 * results) to paste into any AI chat or send to a reviewer. "Hide names" leaves out the project
 * name, client, location and contractor.
 */
export function reviewPack(state: AppState, t: TakeoffState, res: TakeoffResult, issues: CheckIssue[], hideNames: boolean): string {
  const L: string[] = [];
  const pr = state.project || ({} as any);
  L.push('wXp REVIEW PACK');
  L.push('Please review this construction estimate (Papua New Guinea, Kina). Reply with numbered suggestions, one per line, each saying what to change and why.');
  L.push('');
  L.push(`Project: ${hideNames ? '(hidden)' : pr.name || '(no name)'}${hideNames ? '' : `${pr.location ? ` · ${pr.location}` : ''}${pr.client ? ` · client ${pr.client}` : ''}`}`);
  L.push(`Made: ${new Date().toISOString().slice(0, 10)}`);
  const s = t.settings;
  L.push(`Take-off settings: mixes ${s.mixPreset}, concrete ${s.concreteSupply === 'site' ? 'mixed on site' : 'ready-mixed'}, trimmer/jack studs ${s.jackStuds ? 'on' : 'off'}, lintels ${s.lintels ? 'on' : 'off'}, waste ${Object.entries(s.waste).filter(([, v]) => v).map(([k, v]) => `${tradeLabel(k as any)} ${v}%`).join(', ')}`);
  L.push('');
  L.push(`== TAKE-OFF ELEMENTS (${t.elements.length}) ==`);
  for (const e of t.elements) {
    const k = kindById(e.kind);
    const p = { ...(e.params || {}) };
    L.push(`- ${e.name} [${k?.label ?? e.kind}]${e.on === false ? ' (OFF)' : ''}: ${JSON.stringify(p)}`);
  }
  L.push('');
  L.push('== TAKE-OFF SUMMARY (measured → +waste → order) ==');
  for (const tr of TRADES) {
    const rs = res.summary.filter(r => r.trade === tr.id && !r.info);
    if (!rs.length) continue;
    L.push(`# ${tr.label}`);
    for (const r of rs) L.push(`  ${r.desc}${r.size ? ` (${r.size})` : ''}: ${fmt(r.net)} ${r.unit}${r.wastePct ? ` +${r.wastePct}%` : ''} → ${fmt(r.order)} ${r.orderUnit}${r.cons ? ' [consumable]' : ''}`);
  }
  L.push('');
  L.push('== BOQ ==');
  let grand = 0;
  for (const c of state.categories) {
    const its = c.items.filter(it => (it.overrides?.enabled ?? it.enabled) !== false && it.description);
    if (!its.length) continue;
    const sub = its.reduce((a, it) => a + (it.total || 0), 0);
    grand += sub;
    L.push(`# ${c.label} (K${sub.toFixed(2)})`);
    for (const it of its) L.push(`  ${it.itemNo || ''} ${it.description}${it.size && it.size !== '-' ? ` (${it.size})` : ''}: ${fmt(it.qty || 0)} ${it.unit || ''} × K${(it.rate || 0).toFixed(2)} = K${(it.total || 0).toFixed(2)}${it.takeoffKey ? ' [from take-off]' : ''}`);
  }
  L.push(`BOQ materials total: K${grand.toFixed(2)}`);
  L.push('');
  L.push(`== PROJECT CHECK (${issues.length}) ==`);
  for (const i of issues) L.push(`- [${i.level}] ${i.area}: ${i.text}`);
  let text = L.join('\n');
  if (hideNames) for (const v of [pr.name, pr.client, pr.location, pr.contractor].filter((x: any) => typeof x === 'string' && x.trim().length > 2)) text = text.split(v).join('(hidden)');
  return text;
}

/** Turn pasted review text into separate notes (numbered or bulleted lines; blank lines split paragraphs). */
export function parseReviewNotes(text: string): string[] {
  const lines = text.replace(/\r/g, '').split('\n');
  const notes: string[] = [];
  let cur = '';
  const flush = () => { const x = cur.trim(); if (x) notes.push(x); cur = ''; };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    const m = l.match(/^(?:\d+[.)]|[-*•]|\[ ?\])\s+(.*)$/);
    if (m) { flush(); cur = m[1]; } else cur = cur ? `${cur} ${l}` : l;
  }
  flush();
  return notes;
}
