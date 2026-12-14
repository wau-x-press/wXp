/**
 * v6.2 Quote stages: 1 Indicative estimate (client pack: trade totals + plan, 4 elevations, 2 perspectives,
 * marked "indicative, not a quote") → 2 Formal quote (from the final BOQ: scope, inclusions, exclusions,
 * validity, payment stages, signature) → 3 Variations (numbered, signed before the work is done).
 * Saved with the project (state.quoteDocs). PDFs go to <project folder>/packages/ when the wXp folder is ready.
 */
import { AppState } from '../types';
import { getContingencyAmount, getMaterialsTotal } from '../engine';
import { TRADES, TradeId } from './model';
import type { RoughPrice } from './rough';

export const VIEW_SLOTS: { id: string; label: string; match: RegExp }[] = [
  { id: 'plan', label: 'Floor plan', match: /plan/i },
  { id: 'elevation-front', label: 'Front elevation', match: /elev.*(front|1|north)|front/i },
  { id: 'elevation-right', label: 'Right elevation', match: /elev.*(right|2|east)|right/i },
  { id: 'elevation-back', label: 'Back elevation', match: /elev.*(back|rear|3|south)|back|rear/i },
  { id: 'elevation-left', label: 'Left elevation', match: /elev.*(left|4|west)|left/i },
  { id: 'perspective-1', label: 'Perspective 1', match: /persp\w*[-_ ]?1|3d[-_ ]?1|view[-_ ]?1/i },
  { id: 'perspective-2', label: 'Perspective 2', match: /persp\w*[-_ ]?2|3d[-_ ]?2|view[-_ ]?2/i },
];

export interface Variation { id: string; no: number; date: string; title: string; desc: string; amount: number; status: 'draft' | 'signed'; signedBy: string; signedDate: string }
export interface IssuedDoc { kind: 'estimate' | 'quote' | 'variation'; rev: string; date: string; fileName: string; total: number }
export interface QuoteDocs {
  stage: 'estimate' | 'quote' | 'signed';
  views: Record<string, string>;            // slot id → wxp-files/… image url
  viewSource?: Record<string, string>;      // v6.4: slot id → which folder picture it came from
  estimateNotes: string;                     // assumptions / provisional sums shown on the client pack
  quoteNo: string;
  scope: string; inclusions: string; exclusions: string;
  validityDays: number;
  payStages: { label: string; pct: number }[];
  signedBy: string; signedDate: string;
  variations: Variation[];
  issued: IssuedDoc[];
}

export function defaultQuoteDocs(): QuoteDocs {
  return {
    stage: 'estimate', views: {},
    estimateNotes: 'Indicative only, based on the concept design. Services, finishes and site works not drawn are provisional sums. Final price follows the formal quote.',
    quoteNo: '', scope: '', inclusions: '', exclusions: 'Council / building permit fees\nSite works beyond the building footprint unless listed\nFurniture and appliances',
    validityDays: 30,
    payStages: [{ label: 'Deposit on signing', pct: 20 }, { label: 'Floor and frame', pct: 30 }, { label: 'Roof on, lock-up', pct: 30 }, { label: 'Practical completion', pct: 20 }],
    signedBy: '', signedDate: '', variations: [], issued: [],
  };
}
export const quoteDocsOf = (s: AppState): QuoteDocs => ({ ...defaultQuoteDocs(), ...(s.quoteDocs || {}) });

const c2 = (n: number) => Math.round(n * 100) / 100;

/** Trade totals for the client pack: materials per trade (from the rough price), then labour and the rest. */
export function tradeTotals(p: RoughPrice): { rows: { trade: TradeId; label: string; total: number }[]; labour: number; other: number; grand: number } {
  const by = new Map<TradeId, number>();
  for (const r of p.rows) by.set(r.trade, (by.get(r.trade) || 0) + r.total);
  const rows = TRADES.filter(t => by.has(t.id)).map(t => ({ trade: t.id, label: t.label, total: c2(by.get(t.id)!) }));
  const other = c2(p.grand - p.materials - p.labour);
  return { rows, labour: p.labour, other, grand: p.grand };
}

/** Formal quote: BOQ category totals, then labour, freight and contingency as the Cost Toggles set them. */
export function boqTotals(s: AppState): { rows: { label: string; total: number }[]; materials: number; labour: number; freight: number; contingency: number; grand: number } {
  const rows = s.categories.map(c => ({ label: c.label, total: c2(c.items.reduce((a, i) => a + ((i.enabled ?? true) ? (i.total || 0) : 0), 0)) })).filter(r => r.total > 0);
  const materials = c2(getMaterialsTotal(s));
  const t = s.costToggles;
  const labour = t?.labour ? c2(materials * (t.labourRate / 100)) : 0;
  const freight = t?.freight ? c2(materials * (t.freightRate / 100)) : 0;
  const contingency = c2(getContingencyAmount(s, materials));
  return { rows, materials, labour, freight, contingency, grand: c2(materials + labour + freight + contingency) };
}

export const signedVariations = (q: QuoteDocs) => c2(q.variations.filter(v => v.status === 'signed').reduce((a, v) => a + (+v.amount || 0), 0));

/** Next revision letter for a document kind: A, B, C… (variations are numbered instead). */
export function nextRev(q: QuoteDocs, kind: IssuedDoc['kind'], key = ''): string {
  const n = q.issued.filter(d => d.kind === kind && (kind !== 'variation' || d.fileName.includes(key))).length;
  return String.fromCharCode(65 + (n % 26));
}

/* ------------------------------------------------------------------ documents (HTML for the PDF maker) */
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const kina = (n: number) => `K${(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
const list = (s: string) => lines(s).length ? `<ul>${lines(s).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">None listed.</p>';

const CSS = `@page { size: A4; margin: 14mm; }
body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10.5pt; }
h1 { font-size: 20pt; margin: 0 0 2mm; color: #0f3d3e; } h2 { font-size: 12pt; margin: 6mm 0 2mm; color: #0f3d3e; border-bottom: 1px solid #0f3d3e; padding-bottom: 1mm; }
.head { display: flex; justify-content: space-between; gap: 8mm; border-bottom: 3px solid #0f3d3e; padding-bottom: 3mm; margin-bottom: 4mm; }
.muted { color: #555; } .tag { display: inline-block; background: #fdecc8; color: #7a4a00; border: 1px solid #e0b252; border-radius: 3px; padding: 1mm 2.5mm; font-weight: bold; font-size: 9pt; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 1.6mm 2mm; border-bottom: 1px solid #ddd; text-align: left; } td.n, th.n { text-align: right; white-space: nowrap; }
tr.total td { font-weight: bold; font-size: 12pt; border-top: 2px solid #0f3d3e; border-bottom: none; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; } .grid figure { margin: 0; } .grid img, .wide img { width: 100%; border: 1px solid #ccc; }
figcaption { font-size: 8.5pt; color: #444; margin-top: 1mm; } .wide { margin-bottom: 4mm; }
.sign { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; margin-top: 10mm; } .sign div { border-top: 1px solid #111; padding-top: 1.5mm; font-size: 9pt; }`;

function header(s: AppState, title: string, sub: string, tag?: string) {
  const p = s.project;
  return `<div class="head"><div><h1>${esc(title)}</h1><div class="muted">${esc(sub)}</div>${tag ? `<div style="margin-top:2mm"><span class="tag">${esc(tag)}</span></div>` : ''}</div>
  <div style="text-align:right">${p.contractor ? `<b>${esc(p.contractor)}</b><br>` : ''}${p.name ? `<span class="muted">Project:</span> ${esc(p.name)}` : ''}${p.location ? `<br><span class="muted">Site:</span> ${esc(p.location)}` : ''}${p.client ? `<br><span class="muted">Client:</span> ${esc(p.client)}` : ''}</div></div>`;
}
const doc = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;

export function estimateHtml(s: AppState, q: QuoteDocs, p: RoughPrice, rev: string, date: string): string {
  const tt = tradeTotals(p);
  const v = (id: string) => q.views[id] ? `<figure><img src="${esc(q.views[id])}"><figcaption>${esc(VIEW_SLOTS.find(x => x.id === id)?.label)}</figcaption></figure>` : '';
  const plan = q.views.plan ? `<div class="wide">${v('plan')}</div>` : '';
  const elev = ['elevation-front', 'elevation-right', 'elevation-back', 'elevation-left'].map(v).join('');
  const persp = ['perspective-1', 'perspective-2'].map(v).join('');
  return doc(`${header(s, 'Indicative estimate', `Revision ${rev} · ${date}`, 'Indicative only — not a quote')}
  ${persp ? `<div class="grid">${persp}</div>` : ''}
  <h2>Estimate by trade</h2>
  <table><thead><tr><th>Trade</th><th class="n">Amount</th></tr></thead><tbody>
  ${tt.rows.map(r => `<tr><td>${esc(r.label)}</td><td class="n">${kina(r.total)}</td></tr>`).join('')}
  ${tt.labour > 0 ? `<tr><td>Labour</td><td class="n">${kina(tt.labour)}</td></tr>` : ''}
  ${tt.other > 0.004 ? `<tr><td>Freight and contingency</td><td class="n">${kina(tt.other)}</td></tr>` : ''}
  <tr class="total"><td>Indicative total</td><td class="n">${kina(tt.grand)}</td></tr></tbody></table>
  ${q.estimateNotes ? `<h2>Notes</h2>${list(q.estimateNotes)}` : ''}
  ${plan || elev ? `<div style="break-before:page"></div><h2>Drawings</h2>${plan}<div class="grid">${elev}</div>` : ''}`);
}

export function quoteHtml(s: AppState, q: QuoteDocs, rev: string, date: string): string {
  const b = boqTotals(s);
  const stages = q.payStages.filter(x => x.label && x.pct > 0);
  const until = new Date(Date.now() + q.validityDays * 864e5).toISOString().slice(0, 10);
  return doc(`${header(s, 'Quotation', `${q.quoteNo ? `No. ${q.quoteNo} · ` : ''}Revision ${rev} · ${date} · valid until ${until}`)}
  ${q.scope ? `<h2>Scope of work</h2>${lines(q.scope).map(x => `<p style="margin:0 0 1.5mm">${esc(x)}</p>`).join('')}` : ''}
  <h2>Price</h2>
  <table><thead><tr><th>Section</th><th class="n">Amount</th></tr></thead><tbody>
  ${b.rows.map(r => `<tr><td>${esc(r.label)}</td><td class="n">${kina(r.total)}</td></tr>`).join('')}
  ${b.labour ? `<tr><td>Labour</td><td class="n">${kina(b.labour)}</td></tr>` : ''}
  ${b.freight ? `<tr><td>Freight</td><td class="n">${kina(b.freight)}</td></tr>` : ''}
  ${b.contingency ? `<tr><td>Contingency</td><td class="n">${kina(b.contingency)}</td></tr>` : ''}
  <tr class="total"><td>Quoted price</td><td class="n">${kina(b.grand)}</td></tr></tbody></table>
  <div class="grid"><div><h2>Included</h2>${list(q.inclusions)}</div><div><h2>Not included</h2>${list(q.exclusions)}</div></div>
  ${stages.length ? `<h2>Payment stages</h2><table><tbody>${stages.map(x => `<tr><td>${esc(x.label)}</td><td class="n">${x.pct}%</td><td class="n">${kina(b.grand * x.pct / 100)}</td></tr>`).join('')}</tbody></table>` : ''}
  <p class="muted" style="margin-top:4mm">This quotation is valid for ${q.validityDays} days. Work starts when it is signed. Any change to the work is done by a signed variation.</p>
  <div class="sign"><div>Accepted by the client (name, signature, date)</div><div>For the builder (name, signature, date)</div></div>`);
}

export function variationHtml(s: AppState, q: QuoteDocs, v: Variation, date: string): string {
  const base = boqTotals(s).grand;
  const before = c2(q.variations.filter(x => x.status === 'signed' && x.id !== v.id).reduce((a, x) => a + (+x.amount || 0), 0));
  return doc(`${header(s, `Variation No. ${v.no}`, `${v.date || date}${q.quoteNo ? ` · to quotation ${q.quoteNo}` : ''}`)}
  <h2>${esc(v.title || 'Change to the work')}</h2>
  ${lines(v.desc).map(x => `<p style="margin:0 0 1.5mm">${esc(x)}</p>`).join('')}
  <table style="margin-top:4mm"><tbody>
  <tr><td>Quoted price</td><td class="n">${kina(base)}</td></tr>
  <tr><td>Signed variations before this one</td><td class="n">${kina(before)}</td></tr>
  <tr><td><b>This variation</b></td><td class="n"><b>${v.amount < 0 ? '−' : ''}${kina(Math.abs(+v.amount || 0))}</b></td></tr>
  <tr class="total"><td>New contract price</td><td class="n">${kina(base + before + (+v.amount || 0))}</td></tr></tbody></table>
  <p class="muted" style="margin-top:4mm">This change is carried out only after both parties sign below.</p>
  <div class="sign"><div>Approved by the client (name, signature, date)</div><div>For the builder (name, signature, date)</div></div>`);
}
