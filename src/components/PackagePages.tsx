import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell } from 'recharts';
import type { AppState, EstimateItem } from '../types';
import { buildCutList, CUT_LIST_TITLE, displayTimberSize, timberGroups, timberLengthOf } from '../lib/timberCut';
import { CURRENCY_FORMAT } from '../types';
import { getCategorySubtotal, getMaterialsTotal, getGrandTotal, getContingencyAmount, getVersionMaterialsTotal, getVersionGrandTotal } from '../engine';
import CoverSheet from './CoverSheet';
import { InvoiceSheet, DrawingsPreviewPages, DraftSketchPreviewPages, type PackageDocKey } from './PrintView';
import { getPackageSettings, type DocPaper, type PackageDocRow } from '../lib/finalPackage';
import { printedQuoteRefs, type QuoteRef } from '../lib/quoteRefs';
import { mergedDrawings } from '../lib/sketchDrawings';

/**
 * v3.70 — every Final Package document as real, separate sheets of paper.
 * The same component renders the on-screen preview (stamp = true, shows the
 * header/footer bars mergeFinalPackage adds) and the hidden PDF copy
 * (stamp = false; the merge endpoint stamps the real PDF).
 * Inline styles only: the PDF HTML has no Tailwind.
 */
export const MM = 96 / 25.4;
const NAVY = '#1e3a5f';
const GOLD = '#c9a227';
const FONT = "'Montserrat', 'Helvetica Neue', sans-serif";
const PAD = { top: 13, bottom: 13, left: 15, right: 10 }; // mm, clear of the stamp bands
const PIE = ['#1e3a5f', '#c9a227', '#3b7ea1', '#8fb339', '#d9822b', '#7a4f9a', '#2a9d8f', '#e76f51', '#6c757d', '#b5838d'];

export interface SheetCtx {
  paper: DocPaper; stamp: boolean; label: string; project: string;
  startPage: number; total: number; onPages?: (n: number) => void;
}

/* ---------- Sheet frame + stamp ---------- */

/** One colour per document so the reader always knows where they are (mirrors mergeFinalPackage). */
export function sectionColor(label: string) {
  const l = label.toLowerCase();
  if (l.includes('transmittal')) return '#4a5463';
  if (l.includes('3d')) return '#6e4099';
  if (l.includes('drawing')) return '#1f6b9e';
  if (l.includes('summary')) return '#0f756e';
  if (l.includes('bill') || l.includes('boq')) return NAVY;
  if (l.includes('material')) return '#b3541a';
  if (l.includes('timber')) return '#4d7321';
  if (l.includes('invoice')) return GOLD;
  return NAVY;
}
const SECTION_ORDER = ['transmittal', '3d', 'drawing', 'summary', 'bill', 'material', 'timber', 'invoice'];

function Stamp({ paper, label, project, sheet, sheets, page, total }: { paper: DocPaper; label: string; project: string; sheet: number; sheets: number; page: number; total: number }) {
  if (label === 'Cover Page') return null;
  const k = Math.max(0.8, Math.min(1.6, (paper.w * 72 / 25.4) / 595)); // mirrors mergeFinalPackage
  const pt = (n: number) => `${n * k}pt`;
  const color = sectionColor(label);
  const si = Math.max(0, SECTION_ORDER.findIndex(s => label.toLowerCase().includes(s)));
  const hPt = paper.h * 72 / 25.4;
  const tabH = Math.min((hPt * 0.76) / SECTION_ORDER.length, 120 * k);
  const txt: CSSProperties = { position: 'absolute', fontSize: pt(6), lineHeight: 1, color: '#000000', fontFamily: 'Helvetica, Arial, sans-serif', whiteSpace: 'nowrap' };
  return (
    <>
      <div style={{ position: 'absolute', right: 0, top: `${hPt * 0.12 + si * tabH + 1}pt`, width: pt(9), height: `${tabH - 2}pt`, background: color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ transform: 'rotate(-90deg)', color: '#fff', fontSize: pt(5), fontWeight: 700, whiteSpace: 'nowrap', fontFamily: 'Helvetica, Arial, sans-serif' }}>{label.toUpperCase()}</span>
      </div>
      <div style={{ position: 'absolute', left: pt(16), right: pt(16), bottom: pt(13), height: pt(0.4), background: '#d9dee5' }} />
      <span style={{ ...txt, bottom: pt(6), left: pt(16) }}>wXp · {project}</span>
      <span style={{ ...txt, bottom: pt(6), right: pt(16) }}><span style={{ color }}>{label}{sheets > 1 ? ` ${sheet}/${sheets}` : ''}</span>&nbsp;&nbsp;&nbsp;<b style={{ color: NAVY }}>{page} / {total}</b></span>
    </>
  );
}

/** Content is laid out on an A4-sized canvas, then scaled up so A3 (or any larger paper) is filled edge to edge in the same proportions. */
export const paperZoom = (paper: DocPaper) => paper.h > paper.w ? Math.max(1, paper.w / 210) : 1;

function Sheet({ ctx, i, n, children, padded = true, zoom }: { ctx: SheetCtx; i: number; n: number; children: ReactNode; padded?: boolean; zoom?: number }) {
  const last = i === n - 1;
  const z = zoom ?? paperZoom(ctx.paper);
  return (
    <div data-sheet={`${ctx.label}:${i}`} style={{
      width: `${ctx.paper.w}mm`, height: `${ctx.paper.h}mm`, position: 'relative', overflow: 'hidden', background: '#fff', color: '#000000',
      fontFamily: FONT, fontSize: '10px', lineHeight: 1.45, fontWeight: 500, boxSizing: 'border-box',
      pageBreakAfter: last ? 'auto' : 'always', breakAfter: last ? 'auto' : 'page', boxShadow: ctx.stamp ? '0 8px 28px rgba(0,0,0,.18)' : undefined,
    }}>
      <div style={{ position: 'absolute', top: 0, left: 0, width: `${ctx.paper.w / z}mm`, height: `${ctx.paper.h / z}mm`, zoom: z } as CSSProperties}>
      <div style={padded ? { position: 'absolute', top: `${PAD.top}mm`, bottom: `${PAD.bottom}mm`, left: `${PAD.left}mm`, right: `${PAD.right}mm`, overflow: 'hidden' } : { position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {children}
      </div>
      </div>
      {ctx.stamp && <Stamp paper={ctx.paper} label={ctx.label} project={ctx.project} sheet={i + 1} sheets={n} page={ctx.startPage + i} total={ctx.total} />}
    </div>
  );
}

function Stack({ ctx, children }: { ctx: SheetCtx; children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: ctx.stamp ? 28 : 0 }}>{children}</div>;
}

/* ---------- Pagination ---------- */

/** keep: number of following blocks that must land on the same page (e.g. a banner + its table head + first row). */
export interface Block { key: string; node: ReactNode; group?: string; head?: boolean; keep?: number }

/** Measures each block at the sheet's content width and packs them into pages; a group's
 *  continuation header is repeated at the top of any page that starts mid-group. */
function Paged({ ctx, blocks, contHeads }: { ctx: SheetCtx; blocks: Block[]; contHeads: Record<string, ReactNode> }) {
  const meas = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<{ cont?: string; items: number[] }[] | null>(null);
  const [tick, setTick] = useState(0);
  const z = paperZoom(ctx.paper);
  const w = (ctx.paper.w / z - PAD.left - PAD.right) * MM;
  const avail = (ctx.paper.h / z - PAD.top - PAD.bottom) * MM - 2;

  useLayoutEffect(() => {
    const el = meas.current; if (!el) return;
    const h = [...el.querySelectorAll<HTMLElement>('[data-b]')].map(n => n.offsetHeight);
    const ch: Record<string, number> = {};
    el.querySelectorAll<HTMLElement>('[data-c]').forEach(n => { ch[n.dataset.c!] = n.offsetHeight; });
    const out: { cont?: string; items: number[] }[] = [];
    let cur: { cont?: string; items: number[] } = { items: [] }; let used = 0;
    blocks.forEach((b, i) => {
      let need = h[i] + (b.head && blocks[i + 1]?.group === b.group ? h[i + 1] || 0 : 0);
      for (let k = 1; k <= (b.keep || 0); k++) need += h[i + k] || 0;
      if (b.head && b.group) {
        // Whole section height; a short section never splits, a long one starts with at least 4 rows.
        let gh = 0, rows = 0;
        for (let k = i; k < blocks.length && blocks[k].group === b.group; k++) { gh += h[k]; rows++; }
        if (gh <= avail * 0.5) need = Math.max(need, gh);
        else for (let k = 1; k <= Math.min(4, rows - 1); k++) need = Math.max(need, h.slice(i, i + k + 1).reduce((s, x) => s + x, 0));
      }
      if (used + need > avail && cur.items.length) {
        // Don't strand 1–2 rows of a section on the next page: carry a couple of rows over with them.
        const carry: number[] = [];
        if (b.group && !b.head) {
          let left = 0; for (let k = i; k < blocks.length && blocks[k].group === b.group; k++) left++;
          while (left + carry.length < 3 && cur.items.length > 2) {
            const j = cur.items[cur.items.length - 1];
            if (blocks[j].group !== b.group || blocks[j].head) break;
            carry.unshift(cur.items.pop()!);
          }
        }
        out.push(cur);
        const cont = b.group && !b.head ? b.group : undefined;
        cur = { cont, items: carry }; used = (cont ? ch[cont] || 0 : 0) + carry.reduce((s, j) => s + h[j], 0);
      }
      cur.items.push(i); used += h[i];
    });
    if (cur.items.length) out.push(cur);
    setPages(p => JSON.stringify(p) === JSON.stringify(out) ? p : out);
  });
  useEffect(() => {
    const el = meas.current; if (!el) return;
    const ro = new ResizeObserver(() => setTick(t => t + 1)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  void tick;
  const n = pages?.length || 1;
  useEffect(() => { ctx.onPages?.(n); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={meas} data-measure aria-hidden style={{ position: 'absolute', left: -20000, top: 0, width: w, visibility: 'hidden', fontFamily: FONT, fontSize: '10px', lineHeight: 1.45 }}>
        {blocks.map(b => <div key={b.key} data-b style={{ display: 'flow-root' }}>{b.node}</div>)}
        {Object.entries(contHeads).map(([g, node]) => <div key={g} data-c={g} style={{ display: 'flow-root' }}>{node}</div>)}
      </div>
      <Stack ctx={ctx}>
        {(pages || [{ items: blocks.map((_, i) => i) }]).map((p, i) => (
          <Sheet key={i} ctx={ctx} i={i} n={n}>
            {p.cont && contHeads[p.cont] && <div style={{ display: 'flow-root' }}>{contHeads[p.cont]}</div>}
            {p.items.filter(j => blocks[j]).map(j => <div key={blocks[j].key} style={{ display: 'flow-root' }}>{blocks[j].node}</div>)}
          </Sheet>
        ))}
      </Stack>
    </>
  );
}

/** Single-layout documents (cover, invoice): shown as sheets, sliced if taller than one page. */
/** Continuation sheets start this far down so sliced content never touches the paper edge. */
const CONT_TOP = 12 * MM;
/** Smallest shrink that still reads as a crisp, premium page; beyond this the document flows onto more pages. */
const MIN_FIT = 0.86;
/** Space kept clear at the bottom of a shrunk page for the footer stamp. */
const STAMP_BAND = 7 * MM;

/** Picks clean cut lines: never through a block (table row, text line, box) shorter than half a page. */
function smartCuts(el: HTMLElement, ph: number): number[] {
  const total = el.scrollHeight;
  const base = el.getBoundingClientRect().top;
  const rects: [number, number][] = [];
  el.querySelectorAll<HTMLElement>('*').forEach(n => {
    const r = n.getBoundingClientRect();
    const h = r.height;
    if (h > 2 && h < ph * 0.5) rects.push([r.top - base, r.bottom - base]);
  });
  const cuts = [0];
  let start = 0, first = true;
  while (total - start > (first ? ph : ph - CONT_TOP) + 1) {
    const limit = start + (first ? ph : ph - CONT_TOP);
    let cut = limit;
    const minCut = start + (limit - start) * 0.55; // don't leave a mostly blank sheet
    for (let guard = 0; guard < 400; guard++) {
      const crossing = rects.find(([t, b]) => t < cut - 0.5 && b > cut + 0.5);
      if (!crossing) break;
      cut = crossing[0];
      if (cut <= minCut) { cut = limit; break; }
    }
    cuts.push(cut); start = cut; first = false;
  }
  cuts.push(total);
  return cuts;
}

/** Full bleed: the document's own fixed A4 width/margins give way to the sheet, and a single page stretches to the sheet's height. */
const BLEED_CSS = `[data-bleed] > * { width: 100% !important; max-width: none !important; margin-left: 0 !important; margin-right: 0 !important; min-height: var(--bleed-h, 0px) !important; box-sizing: border-box; }`;

function Sliced({ ctx, children, scaleUp = true, minFit = MIN_FIT }: { ctx: SheetCtx; children: ReactNode; scaleUp?: boolean; minFit?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{ scale: number; cuts: number[] }>({ scale: 1, cuts: [0, Infinity] });
  const z = scaleUp ? paperZoom(ctx.paper) : 1;
  const ph = (ctx.paper.h / z) * MM;
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const m = () => {
      const h = el.scrollHeight;
      const fit = (ph - STAMP_BAND) / h;
      const next = h <= ph - STAMP_BAND + 1 ? { scale: 1, cuts: [0, h] }
        : fit >= minFit ? { scale: fit, cuts: [0, h] }
        : { scale: 1, cuts: smartCuts(el, ph - STAMP_BAND) };
      setLayout(p => JSON.stringify(p) === JSON.stringify(next) ? p : next);
    };
    m(); const ro = new ResizeObserver(m); ro.observe(el);
    return () => ro.disconnect();
  }, [ph, minFit]);
  const n = Math.max(1, layout.cuts.length - 1);
  const band = ctx.label === 'Cover Page' ? 0 : STAMP_BAND;
  useEffect(() => { ctx.onPages?.(n); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <style>{BLEED_CSS}</style>
      <div ref={ref} data-measure data-bleed aria-hidden style={{ position: 'absolute', left: -20000, top: 0, width: `${ctx.paper.w / z}mm`, visibility: 'hidden' }}>{children}</div>
      <Stack ctx={ctx}>
        {Array.from({ length: n }, (_, i) => {
          const from = layout.cuts[i], to = layout.cuts[i + 1];
          const top = i ? CONT_TOP : 0;
          const last = i === n - 1;
          // Last sheet of a multi-sheet doc: never clip, and stretch so the document's footer sits at the sheet bottom.
          const bleedH = n === 1 ? `${(ph - band) / layout.scale}px` : last ? `${from + ph - band - top}px` : '0px';
          return (
            <Sheet key={i} ctx={ctx} i={i} n={n} padded={false} zoom={z}>
              <div style={{ position: 'absolute', top, left: 0, width: '100%', height: last || !Number.isFinite(to) ? ph - top : to - from, overflow: 'hidden' }}>
                <div data-bleed style={{ ...(layout.scale < 1
                  ? { width: `${100 / layout.scale}%`, transform: `scale(${layout.scale})`, transformOrigin: 'top left' }
                  : { position: 'absolute', top: -from, left: 0, width: '100%' }), ['--bleed-h' as string]: bleedH }}>{children}</div>
              </div>
            </Sheet>
          );
        })}
      </Stack>
    </>
  );
}

/** Drawings / 3D drafts already render one element per sheet; count them and tag them. */
function Native({ ctx, children }: { ctx: SheetCtx; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current?.firstElementChild; if (!root) return;
    const kids = [...root.children] as HTMLElement[];
    kids.forEach((k, i) => {
      k.dataset.sheet = `${ctx.label}:${i}`;
      if (ctx.stamp) { k.style.marginTop = i ? '28px' : '0'; k.style.boxShadow = '0 8px 28px rgba(0,0,0,.18)'; k.style.width = 'fit-content'; k.style.marginLeft = 'auto'; k.style.marginRight = 'auto'; }
    });
    ctx.onPages?.(Math.max(1, kids.length));
  });
  return <div ref={ref}>{children}</div>;
}

/* ---------- Shared bits ---------- */

const td = (extra?: CSSProperties): CSSProperties => ({ padding: '4px 5px', verticalAlign: 'top', ...extra });
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const tbl: CSSProperties = { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '9.5px' };

function Row({ cols, children, bg, style }: { cols: string[]; children: ReactNode; bg?: string; style?: CSSProperties }) {
  return (
    <table style={tbl}><colgroup>{cols.map((c, i) => <col key={i} style={{ width: c }} />)}</colgroup>
      <tbody><tr style={{ background: bg, ...style }}>{children}</tr></tbody>
    </table>
  );
}

function DocHeader({ state, title, sub, c = NAVY }: { state: AppState; title: string; sub?: string; c?: string }) {
  const p = state.project;
  const meta = [p.client && `Client: ${p.client}`, p.location, p.date, p.referenceNo && `Ref: ${p.referenceNo}`].filter(Boolean).join('   ·   ');
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 8.5, color: '#000000', paddingBottom: 6, borderBottom: '1px solid #e5e7eb' }}>
        <span style={{ fontWeight: 800, fontSize: 12, color: NAVY, letterSpacing: '-0.3px' }}>w<span style={{ color: GOLD }}>X</span>p <span style={{ fontWeight: 400, fontSize: 8, color: '#000000', letterSpacing: 0 }}>Drafting / QS / Estimating / PM</span></span>
        <span style={{ fontWeight: 600, color: '#000000' }}>{p.name}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'stretch', marginTop: 16 }}>
        <div style={{ width: 6, background: c, borderRadius: 3, marginRight: 12 }} />
        <div>
          <div style={{ fontSize: 26, fontWeight: 800, color: c, letterSpacing: '-0.5px', lineHeight: 1.1 }}>{title}</div>
          {sub && <div style={{ fontSize: 9.5, color: '#000000', marginTop: 3 }}>{sub}</div>}
          {meta && <div style={{ fontSize: 8.5, color: '#000000', marginTop: 3 }}>{meta}</div>}
        </div>
      </div>
    </div>
  );
}

function GroupHead({ title, cols, heads, cont, c = NAVY }: { title: string; cols: string[]; heads: { t: string; right?: boolean; center?: boolean }[]; cont?: boolean; c?: string }) {
  return (
    <div style={{ marginTop: cont ? 0 : 12 }}>
      <div style={{ color: c, fontWeight: 700, fontSize: 11, padding: '4px 0', borderBottom: `2px solid ${c}` }}>{title}{cont && <span style={{ fontWeight: 400, opacity: 0.7 }}> (continued)</span>}</div>
      <Row cols={cols} style={{ borderBottom: '1.5px solid #cbd5e1', color: '#000000' }}>
        {heads.map((h, i) => <th key={i} style={td({ textAlign: h.right ? 'right' : h.center ? 'center' : 'left', fontWeight: 600 })}>{h.t}</th>)}
      </Row>
    </div>
  );
}

const footnote = (name: string): Block => ({ key: 'foot', node: <p style={{ marginTop: 14, textAlign: 'center', fontSize: 9, color: '#000000', fontStyle: 'italic' }}>Sourced from the Bill of Quantities — {name || 'Untitled Project'}</p> });

/* ---------- BOQ ---------- */

const BOQ_COLS = ['6%', '52%', '8%', '9%', '12%', '13%'];
const boqDesc = (it: EstimateItem) => {
  const s = (it.size || '').trim();
  const d = it.description.toLowerCase();
  if (!s || s === '-' || d.includes(s.toLowerCase())) return it.description;
  const words = s.split(/\s+/);
  const first = words[0].toLowerCase();
  const rest = d.includes(first) && words.length > 1 ? words.slice(1).join(' ') : s;
  return `${it.description} ${rest}`;
};
const BOQ_HEADS = [{ t: '#' }, { t: 'Description' }, { t: 'Qty', right: true }, { t: 'Unit', center: true }, { t: 'Rate (K)', right: true }, { t: 'Total (K)', right: true }];

function totalsLines(state: AppState) {
  const mat = getMaterialsTotal(state); const t = state.costToggles;
  return {
    mat,
    labour: t.labour ? mat * t.labourRate / 100 : 0,
    freight: t.freight ? mat * t.freightRate / 100 : 0,
    contingency: getContingencyAmount(state, mat),
    grand: getGrandTotal(state),
  };
}

function TotalsBlock({ state }: { state: AppState }) {
  const t = totalsLines(state); const c = state.costToggles;
  const line = (l: string, v: number, strong?: boolean) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', fontWeight: strong ? 600 : 400, color: strong ? undefined : '#000000' }}><span>{l}</span><span style={num}>{CURRENCY_FORMAT(v)}</span></div>
  );
  return (
    <div style={{ marginTop: 14, marginLeft: 'auto', width: '55%', borderTop: '2px solid #cbd5e1', fontSize: 10 }}>
      {line('Materials Subtotal', t.mat, true)}
      {c.labour && line(`Labour (${c.labourRate}%)`, t.labour)}
      {c.freight && line(`Freight (${c.freightRate}%)`, t.freight)}
      {c.contingency && line(`Contingency (${c.contingencyRate ?? 7}%)`, t.contingency)}
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px', background: NAVY, color: '#fff', fontWeight: 700, fontSize: 12, borderRadius: 4, marginTop: 4 }}><span>GRAND TOTAL</span><span style={num}>{CURRENCY_FORMAT(t.grand)}</span></div>
    </div>
  );
}

function boqBlocks(state: AppState, refs: QuoteRef[] = []): { blocks: Block[]; cont: Record<string, ReactNode> } {
  const blocks: Block[] = [{ key: 'hdr', node: <DocHeader state={state} title="Bill of Quantities" sub="Priced quantities by work section" /> }];
  const cont: Record<string, ReactNode> = {};
  state.categories.forEach(cat => {
    const rows = cat.items.filter(i => i.enabled && i.qty > 0);
    if (!rows.length) return;
    cont[cat.id] = <GroupHead title={cat.label} cols={BOQ_COLS} heads={BOQ_HEADS} cont />;
    blocks.push({ key: `h-${cat.id}`, group: cat.id, head: true, node: <GroupHead title={cat.label} cols={BOQ_COLS} heads={BOQ_HEADS} /> });
    rows.forEach((it, i) => blocks.push({ key: it.id, group: cat.id, node: (
      <Row cols={BOQ_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td({ color: '#000000' })}>{it.displayNo}</td>
        <td style={td()}>{boqDesc(it)}</td>
        <td style={td(num)}>{it.qty}</td>
        <td style={td({ textAlign: 'center' })}>{it.unit}</td>
        <td style={td(num)}>{it.rate > 0 ? it.rate.toFixed(2) : <b style={{ color: '#b91c1c' }}>UNPRICED</b>}</td>
        <td style={td({ ...num, fontWeight: 600 })}>{CURRENCY_FORMAT(it.total)}</td>
      </Row>
    ) }));
    blocks.push({ key: `s-${cat.id}`, group: cat.id, node: (
      <Row cols={BOQ_COLS} style={{ borderTop: '1.5px solid #cbd5e1', fontWeight: 600 }}>
        <td colSpan={5} style={td({ textAlign: 'right' })}>{cat.label} subtotal</td>
        <td style={td(num)}>{CURRENCY_FORMAT(getCategorySubtotal(cat))}</td>
      </Row>
    ) });
  });
  blocks.push({ key: 'tot', node: <TotalsBlock state={state} /> });
  if (refs.length) {
    // One compact, unsplittable block: text shrinks as the list grows so it always stays together.
    const fs = refs.length <= 4 ? 8.5 : refs.length <= 8 ? 7.5 : 6.5;
    const colsN = refs.length <= 3 ? refs.length : refs.length <= 8 ? 2 : 3;
    blocks.push({ key: 'refs', node: (
      <div style={{ paddingTop: 10 }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: NAVY, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Quote References</div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colsN}, 1fr)`, gap: 4, fontSize: fs, lineHeight: 1.3 }}>
          {refs.map(r => (
            <div key={r.key} style={{ borderLeft: `2px solid ${NAVY}`, background: '#f9fafb', padding: '3px 6px' }}>
              <div style={{ fontWeight: 700 }}>{r.supplier}</div>
              <div>{r.ref || '—'} · {r.date || '—'} · {r.items} item{r.items === 1 ? '' : 's'}</div>
            </div>
          ))}
        </div>
      </div>
    ) });
  }
  return { blocks, cont };
}

/* ---------- Materials ---------- */

const MAT_COLS = ['8%', '52%', '22%', '9%', '9%'];
const MAT_HEADS = [{ t: '#' }, { t: 'Description' }, { t: 'Size / Spec' }, { t: 'Qty', right: true }, { t: 'Unit', center: true }];

function materialBlocks(state: AppState) {
  const blocks: Block[] = [{ key: 'hdr', node: <DocHeader state={state} title="Materials List" c={MAT_C} sub="No pricing — for procurement use only" /> }];
  const cont: Record<string, ReactNode> = {};
  state.categories.forEach(cat => {
    const rows = cat.items.filter(i => i.enabled && i.qty > 0);
    if (!rows.length) return;
    cont[cat.id] = <GroupHead title={cat.label} cols={MAT_COLS} heads={MAT_HEADS} c={MAT_C} cont />;
    blocks.push({ key: `h-${cat.id}`, group: cat.id, head: true, node: <GroupHead title={cat.label} cols={MAT_COLS} heads={MAT_HEADS} c={MAT_C} /> });
    rows.forEach((it, i) => blocks.push({ key: it.id, group: cat.id, node: (
      <Row cols={MAT_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td({ color: '#000000' })}>{it.displayNo}</td><td style={td()}>{it.description}</td>
        <td style={td({ color: '#000000' })}>{it.size}</td><td style={td(num)}>{it.qty}</td><td style={td({ textAlign: 'center' })}>{it.unit}</td>
      </Row>
    ) }));
  });
  blocks.push(footnote(state.project.name));
  return { blocks, cont };
}

/* ---------- Timber ---------- */

const TIM_COLS = ['44%', '22%', '14%', '10%', '10%'];
const TIM_HEADS = [{ t: 'Description' }, { t: 'Timber Size' }, { t: 'Length' }, { t: 'Qty', right: true }, { t: 'Unit', center: true }];
const CUT_COLS = ['50%', '15%', '12%', '11%', '12%'];
const CUT_HEADS = [{ t: 'Component' }, { t: 'Size (mm)' }, { t: 'Inches' }, { t: 'Length' }, { t: 'Pieces', right: true }];

function ListBanner({ n, title, sub, bg, fg }: { n: number; title: string; sub: string; bg: string; fg: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: bg, color: fg, borderRadius: 4, padding: '8px 12px', margin: '6px 0 10px' }}>
      <span style={{ fontSize: 18, fontWeight: 800, lineHeight: 1, opacity: 0.85 }}>{n}</span>
      <div>
        <div style={{ fontSize: 13, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>{title}</div>
        <div style={{ fontSize: 8.5, opacity: 0.9 }}>{sub}</div>
      </div>
    </div>
  );
}

function timberBlocks(state: AppState) {
  const blocks: Block[] = [
    { key: 'hdr', node: <DocHeader state={state} title="Timber Schedule & Cut List" c={TIM_C} /> },
    { key: 'b-sched', keep: 2, node: <ListBanner n={1} title="Timber Schedule" sub="Information only — from the Materials List / BOQ" bg={NAVY} fg="#ffffff" /> },
  ];
  const cont: Record<string, ReactNode> = {};
  timberGroups(state).forEach(g => {
    cont[g.id] = <GroupHead title={g.label} cols={TIM_COLS} heads={TIM_HEADS} c={TIM_C} cont />;
    blocks.push({ key: `h-${g.id}`, group: g.id, head: true, node: <GroupHead title={g.label} cols={TIM_COLS} heads={TIM_HEADS} c={TIM_C} /> });
    g.items.forEach((it, i) => blocks.push({ key: it.id, group: g.id, node: (
      <Row cols={TIM_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td()}>{it.description}</td><td style={td({ color: '#000000' })}>{displayTimberSize(it.size)}</td><td style={td({ color: '#000000' })}>{timberLengthOf(it)}</td>
        <td style={td(num)}>{it.qty}</td><td style={td({ textAlign: 'center' })}>{it.unit}</td>
      </Row>
    ) }));
  });
  const pieces = buildCutList(state);
  if (pieces.length) {
    blocks.push({ key: 'b-cut', keep: 2, node: (
      <div style={{ marginTop: 18, paddingTop: 12, borderTop: `2px dashed ${GOLD}` }}>
        <ListBanner n={2} title="Timber Cut List" sub="For sawmill or hardware order — same size & length pieces added together" bg={GOLD} fg="#000000" />
      </div>
    ) });
    const title = CUT_LIST_TITLE;
    cont.cut = <GroupHead title={title} cols={CUT_COLS} heads={CUT_HEADS} c={TIM_C} cont />;
    blocks.push({ key: 'h-cut', group: 'cut', head: true, node: <GroupHead title={title} cols={CUT_COLS} heads={CUT_HEADS} c={TIM_C} /> });
    pieces.forEach((p, i) => blocks.push({ key: `c-${p.key}`, group: 'cut', node: (
      <Row cols={CUT_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td({ lineHeight: 1.35 })}>{p.usedFor}</td><td style={td({ fontWeight: 600 })}>{p.size}</td><td style={td({ color: '#000000' })}>{p.imperial}</td><td style={td({ color: '#000000' })}>{p.length}</td><td style={td({ ...num, fontWeight: 600 })}>{p.qty}</td>
      </Row>
    ) }));
    blocks.push({ key: 'c-total', group: 'cut', node: (
      <Row cols={CUT_COLS}>
        <td style={td({ fontWeight: 700 })} colSpan={4}>Total pieces</td><td style={td({ ...num, fontWeight: 700 })}>{pieces.reduce((s, p) => s + p.qty, 0)}</td>
      </Row>
    ) });
  }
  blocks.push(footnote(state.project.name));
  return { blocks, cont };
}

/* ---------- Summary (dashboard style) ---------- */

const SUM_COLS = ['58%', '24%', '18%'];
const SUM_C = sectionColor('summary');
const MAT_C = sectionColor('material');
const TIM_C = sectionColor('timber');

function summaryBlocks(state: AppState, original: AppState, compareBuilds: boolean) {
  const t = totalsLines(state);
  const cats = state.categories.map(c => ({ name: c.label, value: getCategorySubtotal(c) })).filter(c => c.value > 0).sort((a, b) => b.value - a.value);
  const split = [
    { name: 'Materials', value: t.mat }, { name: 'Labour', value: t.labour }, { name: 'Freight', value: t.freight }, { name: 'Contingency', value: t.contingency },
  ].filter(s => s.value > 0);
  const pct = (v: number, of: number) => of > 0 ? `${((v / of) * 100).toFixed(1)}%` : '—';
  const card = (l: string, v: string, accent?: boolean) => (
    <div style={{ flex: 1, border: '1px solid #e5e7eb', borderTop: `3px solid ${accent ? GOLD : NAVY}`, borderRadius: 6, padding: '8px 10px' }}>
      <div style={{ fontSize: 8, textTransform: 'uppercase', letterSpacing: 1, color: '#000000' }}>{l}</div>
      <div style={{ fontSize: 14, fontWeight: 700, color: NAVY, ...num, textAlign: 'left' }}>{v}</div>
    </div>
  );
  const title = (s: string) => <div style={{ fontSize: 10, fontWeight: 700, color: NAVY, textTransform: 'uppercase', letterSpacing: 1, margin: '14px 0 6px' }}>{s}</div>;
  const blocks: Block[] = [
    { key: 'hdr', node: <DocHeader state={state} title="Cost Summary" c={SUM_C} sub={`Project cost overview by work section · ${state.dimensions.length}m × ${state.dimensions.width}m × ${state.dimensions.height}m`} /> },
    { key: 'cards', node: (
      <div style={{ display: 'flex', gap: 8 }}>
        {card('Grand total', CURRENCY_FORMAT(t.grand), true)}
        {card('Materials', CURRENCY_FORMAT(t.mat))}
        {card('Floor area', `${(state.dimensions.length * state.dimensions.width).toFixed(2)} m²`)}
        {card('Cost / m²', state.dimensions.length * state.dimensions.width > 0 ? CURRENCY_FORMAT(t.grand / (state.dimensions.length * state.dimensions.width)) : '—')}
      </div>
    ) },
    { key: 'th', node: <>{title('Cost by category')}<Row cols={SUM_COLS} style={{ background: SUM_C, color: '#fff' }}><th style={td({ textAlign: 'left' })}>Category</th><th style={td(num)}>Amount (K)</th><th style={td(num)}>Share</th></Row></>, head: true, group: 'cats' },
    ...cats.map((c, i) => ({ key: `c-${c.name}-${i}`, group: 'cats', node: (
      <Row cols={SUM_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td()}><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: PIE[i % PIE.length], marginRight: 6 }} />{c.name}</td>
        <td style={td(num)}>{CURRENCY_FORMAT(c.value)}</td><td style={td({ ...num, color: '#000000' })}>{pct(c.value, t.mat)}</td>
      </Row>
    ) })),
    { key: 'tot', node: <TotalsBlock state={state} /> },
    { key: 'bar', node: (
      <div>
        {title('Top categories (K)')}
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 6, padding: '8px 4px' }}>
          <BarChart width={640} height={Math.max(80, cats.length * (compareBuilds ? 17 : 22) + 26)} data={cats} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
            <CartesianGrid horizontal={false} stroke="#eef0f3" />
            <XAxis type="number" tick={{ fontSize: 8, fill: '#6b7280' }} tickFormatter={(v: number) => v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : `${v}`} />
            <YAxis type="category" dataKey="name" width={200} interval={0} tick={{ fontSize: 8.5, fill: '#000000' }} />
            <Bar dataKey="value" radius={[0, 3, 3, 0]} isAnimationActive={false} barSize={compareBuilds ? 11 : 14}>
              {cats.map((c, i) => <Cell key={c.name} fill={PIE[i % PIE.length]} />)}
            </Bar>
          </BarChart>
        </div>
      </div>
    ) },
    { key: 'split', node: (
      <div>
        {title('Cost make-up')}
        <div style={{ display: 'flex', height: 18, borderRadius: 4, overflow: 'hidden', border: '1px solid #e5e7eb' }}>
          {split.map((s, i) => <div key={s.name} style={{ width: `${(s.value / (t.grand || 1)) * 100}%`, background: PIE[i] }} />)}
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6, fontSize: 9 }}>
          {split.map((s, i) => (
            <span key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: PIE[i] }} />{s.name} <b>{CURRENCY_FORMAT(s.value)}</b> <span style={{ color: '#000000' }}>({pct(s.value, t.grand)})</span>
            </span>
          ))}
        </div>
      </div>
    ) },
  ];
  if (compareBuilds && original.buildVersions.length) {
    const CMP_COLS = ['46%', '18%', '18%', '18%'];
    const rows = [
      { name: 'Optimised Selection (this proposal)', note: 'Most competitive supplier rate selected for each item', mat: t.mat, grand: t.grand, best: true },
      { name: 'Standard Estimate', note: 'Single-supplier pricing', mat: getMaterialsTotal(original), grand: getGrandTotal(original), best: false },
      ...original.buildVersions.map(v => ({ name: v.name, note: v.supplierName ? `Single-supplier pricing — ${v.supplierName}` : 'Single-supplier pricing', mat: getVersionMaterialsTotal(original, v), grand: getVersionGrandTotal(original, v), best: false })),
    ];
    blocks.push({ key: 'cmp', node: (
      <div>
        {title('Supplier pricing comparison')}
        <Row cols={CMP_COLS} style={{ background: NAVY, color: '#fff' }}><th style={td({ textAlign: 'left' })}>Pricing option</th><th style={td(num)}>Materials (K)</th><th style={td(num)}>Total (K)</th><th style={td(num)}>Your saving</th></Row>
        {rows.map((r, i) => (
          <Row key={r.name + i} cols={CMP_COLS} bg={r.best ? '#eef6f4' : i % 2 === 0 ? '#f9fafb' : undefined} style={r.best ? { fontWeight: 700 } : undefined}>
            <td style={td()}>{r.best && <span style={{ color: SUM_C }}>★ </span>}{r.name} <span style={{ fontSize: 8, fontWeight: 400, color: '#000000' }}>· {r.note}</span></td>
            <td style={td(num)}>{CURRENCY_FORMAT(r.mat)}</td><td style={td(num)}>{CURRENCY_FORMAT(r.grand)}</td>
            <td style={td(num)}>{r.best ? '—' : r.grand - t.grand > 0.005 ? CURRENCY_FORMAT(r.grand - t.grand) : '—'}</td>
          </Row>
        ))}
      </div>
    ) });
  }
  return { blocks, cont: { cats: <Row cols={SUM_COLS} style={{ background: SUM_C, color: '#fff' }}><th style={td({ textAlign: 'left' })}>Category (continued)</th><th style={td(num)}>Amount (K)</th><th style={td(num)}>Share</th></Row> } };
}

/* ---------- Transmittal ---------- */

const DOC_COLS = ['5%', '45%', '22%', '12%', '16%'];
const DRW_COLS = ['5%', '15%', '40%', '8%', '12%', '8%', '12%'];

function transmittalBlocks(state: AppState, rows: PackageDocRow[]) {
  const tx = state.transmittal; const drawings = mergedDrawings(state);
  const company = state.titleBlock.companyName || 'wXp';
  const field = (l: string, v: ReactNode) => <div style={{ display: 'flex', gap: 6 }}><span style={{ fontWeight: 700, color: '#000000', fontSize: 8.5, textTransform: 'uppercase', minWidth: 60 }}>{l}:</span><span style={{ fontWeight: 600 }}>{v}</span></div>;
  const th = (t: string, right?: boolean) => <th style={td({ textAlign: right ? 'right' : 'left', fontWeight: 600 })}>{t}</th>;
  const drwHead = (c?: boolean) => (
    <div style={{ marginTop: c ? 0 : 10 }}>
      <Row cols={DRW_COLS} style={{ background: NAVY, color: '#fff' }}>{th('#')}{th('Drawing No.')}{th(c ? 'Title (continued)' : 'Title')}{th('Rev')}{th('Date')}{th('Size')}{th('Status')}</Row>
    </div>
  );
  const blocks: Block[] = [
    { key: 'hdr', node: (
      <div style={{ textAlign: 'center', marginBottom: 10 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, letterSpacing: 4, textTransform: 'uppercase', color: NAVY, borderBottom: `3px solid ${NAVY}`, paddingBottom: 6, margin: 0 }}>Document Transmittal</h1>
        <div style={{ fontSize: 9, color: '#000000', marginTop: 3 }}>{company}</div>
      </div>
    ) },
    { key: 'meta', node: (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px 20px', border: '1px solid #d1d5db', borderRadius: 6, padding: 10, fontSize: 10, marginBottom: 10 }}>
        {field('To', state.project.client || tx.to || '—')}{field('From', tx.from || '—')}{field('Date', tx.date || '—')}
        {field('Ref', state.project.referenceNo || tx.projectRef || '—')}{field('Project', state.project.name || 'Untitled Project')}
        {field('Purpose', <span style={{ border: `2px solid ${NAVY}`, color: NAVY, padding: '0 6px', borderRadius: 3, fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}>{tx.purpose}</span>)}
      </div>
    ) },
  ];
  if (rows.length) {
    const sheets = rows.reduce((s, r) => s + r.sheets, 0);
    blocks.push({ key: 'docs', node: (
      <div>
        <Row cols={DOC_COLS} style={{ background: NAVY, color: '#fff' }}>{th('#')}{th('Documents in this package')}{th('Paper size')}<th style={td({ textAlign: 'center', fontWeight: 600 })}>Sheets</th>{th('Pages')}</Row>
        {rows.map((r, i) => (
          <Row key={r.label} cols={DOC_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
            <td style={td({ color: '#000000' })}>{r.n}</td><td style={td({ fontWeight: 600 })}>{r.label}</td><td style={td()}>{r.paper}</td>
            <td style={td({ ...num, textAlign: 'center' })}>{r.sheets}</td><td style={td()}>{r.pages}</td>
          </Row>
        ))}
        <Row cols={DOC_COLS} style={{ borderTop: '1.5px solid #cbd5e1', fontWeight: 700 }}>
          <td style={td()} /><td style={td()}>Total · {rows.length} documents · 1 combined PDF</td><td style={td()} /><td style={td({ ...num, textAlign: 'center' })}>{sheets}</td><td style={td()}>1–{sheets}</td>
        </Row>
      </div>
    ) });
  }
  if (drawings.length) {
    blocks.push({ key: 'dh', group: 'drw', head: true, node: drwHead() });
    drawings.forEach((d, i) => blocks.push({ key: d.id, group: 'drw', node: (
      <Row cols={DRW_COLS} bg={i % 2 === 0 ? '#f9fafb' : undefined}>
        <td style={td({ color: '#000000' })}>{i + 1}</td><td style={td({ fontWeight: 700, color: NAVY })}>{d.number}</td><td style={td()}>{d.title || 'Untitled'}</td>
        <td style={td()}>{state.titleBlock?.issue || d.revision}</td><td style={td()}>{d.date}</td><td style={td()}>{d.paperSize || state.paperSize}</td><td style={td()}>{d.status}</td>
      </Row>
    ) }));
  }
  if (tx.notes) blocks.push({ key: 'notes', node: <div style={{ marginTop: 10, border: '1px solid #d1d5db', borderRadius: 6, padding: 8 }}><div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', color: '#000000' }}>Notes / Instructions</div><div style={{ whiteSpace: 'pre-wrap', color: '#000000' }}>{tx.notes}</div></div> });
  const sig = (l: string, name: string, date: string) => (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', color: '#000000' }}>{l}</div>
      <div style={{ marginTop: 28, borderBottom: '1px solid #9ca3af' }} />
      <div style={{ fontSize: 8.5, color: '#000000', marginTop: 3 }}>Name: {name}<br />Signature: ________________<br />Date: {date}</div>
    </div>
  );
  blocks.push({ key: 'sig', node: <div style={{ display: 'flex', gap: 40, marginTop: 16 }}>{sig('Issued By', tx.from || '________________', tx.date || '________________')}{sig('Received By', state.project.client || tx.to || '________________', '________________')}</div> });
  return { blocks, cont: { drw: drwHead(true) } };
}

/* ---------- Entry ---------- */

export function PackageDocSheets({ state, original, doc, ctx, rows, compareBuilds }: {
  state: AppState; original: AppState; doc: PackageDocKey; ctx: SheetCtx; rows: PackageDocRow[]; compareBuilds: boolean;
}) {
  if (doc === 'cover') return <Sliced ctx={ctx} scaleUp={false}><CoverSheet state={state} paperSize={state.paperSize || 'A4'} /></Sliced>;
  if (doc === 'invoice') return <Sliced ctx={ctx} minFit={0.7}><InvoiceSheet state={state} /></Sliced>;
  if (doc === 'drawings') return <Native ctx={ctx}><DrawingsPreviewPages state={state} plain /></Native>;
  if (doc === '3dDraft') return <Native ctx={ctx}><DraftSketchPreviewPages state={state} /></Native>;
  const b = doc === 'full' ? boqBlocks(state, printedQuoteRefs(original, getPackageSettings(original).source)) : doc === 'materials' ? materialBlocks(state) : doc === 'timber' ? timberBlocks(state)
    : doc === 'summary' ? summaryBlocks(state, original, compareBuilds) : transmittalBlocks(state, rows);
  return <Paged ctx={ctx} blocks={b.blocks} contHeads={b.cont} />;
}
