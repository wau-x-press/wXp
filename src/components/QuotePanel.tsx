/**
 * v6.2 Take-Off step 5 "Client & quote": the three quote stages.
 *   1 Indicative estimate = client pack (trade totals + plan, 4 elevations, 2 perspectives), "indicative, not a quote"
 *   2 Quote = formal quote from the final BOQ (scope, inclusions, exclusions, validity, payment stages, signatures)
 *   3 Variations = numbered changes, signed before the work is done
 * Each "Make PDF" saves into <wXp folder>/Projects/<project>/packages/ (or downloads when no folder is set).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from '@/types';
import { Button } from '@/components/ui/button';
import { FileDown, FolderOpen, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { TakeoffState } from '@/takeoff/model';
import { roughPrice } from '@/takeoff/rough';
import { nextDocNumber, syncJobQuote } from '@/business/store';
import { boqTotals, estimateHtml, IssuedDoc, nextRev, QuoteDocs, quoteDocsOf, quoteHtml, signedVariations, tradeTotals, Variation, variationHtml, VIEW_SLOTS } from '@/takeoff/quote';
import { saveFile, resolveFileUrl, isLocalFileUrl } from '@/platform/files';
import { createProjectFolder, projectViews, workspaceInfo, writeProjectFile } from '@/platform/workspace';

export type QuoteSub = 'estimate' | 'quote' | 'variations';
type Sub = QuoteSub;
const kina = (n: number) => `K${(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);
const inCls = 'w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary';
const safe = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim() || 'Project';

/** Preview: local image links (wxp-files/…) become blob URLs so the iframe can show them. */
function usePreview(html: string) {
  const [out, setOut] = useState(html);
  useEffect(() => {
    let live = true;
    (async () => {
      let h = html;
      for (const m of html.matchAll(/src="([^"]+)"/g)) if (isLocalFileUrl(m[1])) h = h.split(m[1]).join(await resolveFileUrl(m[1]));
      if (live) setOut(h);
    })();
    return () => { live = false; };
  }, [html]);
  return out;
}

/** `sub` / `setSub` live in the Take-Off page so a tour step can open a stage before this panel has loaded. */
export default function QuotePanel({ state, t, onChange, sub: subIn, setSub: setSubIn }: { state: AppState; t: TakeoffState; onChange: (p: Partial<AppState>) => void; sub?: Sub | null; setSub?: (s: Sub) => void }) {
  const q = quoteDocsOf(state);
  const set = (p: Partial<QuoteDocs>) => onChange({ quoteDocs: { ...q, ...p } });
  const [own, setOwn] = useState<Sub>(q.stage === 'estimate' ? 'estimate' : q.variations.length ? 'variations' : 'quote');
  const sub = subIn || own;
  const setSub = (s: Sub) => { setOwn(s); setSubIn?.(s); };
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const name = state.project?.name || 'Untitled Project';
  const rough = useMemo(() => roughPrice(state, t), [state, t]);
  const boq = useMemo(() => boqTotals(state), [state]);
  const [varSel, setVarSel] = useState<string | null>(q.variations[q.variations.length - 1]?.id ?? null);
  const v = q.variations.find(x => x.id === varSel) || null;

  const html = useMemo(() => {
    if (sub === 'estimate') return rough ? estimateHtml(state, q, rough, nextRev(q, 'estimate'), today()) : '';
    if (sub === 'quote') return quoteHtml(state, q, nextRev(q, 'quote'), today());
    return v ? variationHtml(state, q, v, today()) : '';
  }, [sub, state, q, rough, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = usePreview(html);

  const issue = async () => {
    if (!html) return;
    setBusy('Making the PDF…'); setMsg('');
    try {
      const kind: IssuedDoc['kind'] = sub === 'estimate' ? 'estimate' : sub === 'quote' ? 'quote' : 'variation';
      const rev = kind === 'variation' ? `V${v!.no}` : nextRev(q, kind);
      const title = kind === 'estimate' ? 'Indicative estimate' : kind === 'quote' ? 'Quotation' : `Variation ${v!.no}`;
      const fileName = `${safe(name)} - ${title}${kind === 'variation' ? '' : ` rev ${rev}`}.pdf`;
      const { renderHtmlToPdf } = await import('@/platform/pdf/renderHtml');
      const out = await renderHtmlToPdf(html, fileName);
      const blob = await (await fetch(out.url)).blob();
      const ws = await workspaceInfo();
      let where = '';
      if (ws.ready) { await createProjectFolder(name, {}, false).catch(() => null); where = (await writeProjectFile(name, 'packages', fileName, blob, true)) || ''; }
      if (!where) { const a = document.createElement('a'); a.href = out.url; a.download = fileName; a.click(); }
      const total = kind === 'estimate' ? rough?.grand || 0 : kind === 'quote' ? boq.grand : +(v?.amount || 0);
      const stage: QuoteDocs['stage'] = kind === 'quote' && q.stage === 'estimate' ? 'quote' : q.stage;
      set({ stage, issued: [...q.issued, { kind, rev, date: today(), fileName, total }] });
      setMsg(where ? `Saved to ${where}` : `Downloaded ${fileName}`);
    } catch (e) { setMsg(`The PDF could not be made: ${e instanceof Error ? e.message : String(e)}`); }
    setBusy('');
  };

  const stages: { id: Sub; n: number; label: string }[] = [{ id: 'estimate', n: 1, label: 'Indicative estimate' }, { id: 'quote', n: 2, label: 'Quote' }, { id: 'variations', n: 3, label: 'Variations' }];
  return (
    <div className="p-3 sm:p-4 space-y-3" data-tour="quote-panel">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Quote stages" data-tour="quote-stages">
        {stages.map(x => (
          <button key={x.id} role="tab" aria-selected={sub === x.id} onClick={() => setSub(x.id)} data-tour={`quote-stage-${x.id}`}
            className={`flex items-center gap-1.5 rounded-md pl-1.5 pr-2.5 h-8 text-xs font-semibold ${sub === x.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>
            <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${sub === x.id ? 'bg-primary-foreground/20' : 'bg-muted'}`}>{x.n}</span>{x.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground" data-tour="quote-status">
          {q.stage === 'signed' ? `Signed${q.signedBy ? ` by ${q.signedBy}` : ''}${q.signedDate ? ` · ${q.signedDate}` : ''} · contract ${kina(boq.grand + signedVariations(q))}` : q.stage === 'quote' ? 'Quote issued, waiting for signature' : 'Concept stage'}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-3">
          {sub === 'estimate' && <EstimateEditor state={state} q={q} set={set} rough={rough} name={name} />}
          {sub === 'quote' && <QuoteEditor q={q} set={set} grand={boq.grand} name={state.project?.name || ''} />}
          {sub === 'variations' && <VariationsEditor q={q} set={set} sel={varSel} setSel={setVarSel} />}
          <div className="flex flex-wrap items-center gap-2">
            <Button className="gap-1.5" onClick={issue} disabled={!html || !!busy} data-tour="quote-pdf"><FileDown className="w-4 h-4" />{busy || 'Make PDF'}</Button>
            {msg && <span className="text-xs text-muted-foreground break-all" role="status">{msg}</span>}
          </div>
          {q.issued.length > 0 && <details className="text-xs"><summary className="cursor-pointer">Issued ({q.issued.length})</summary>
            <ul className="mt-1 space-y-0.5">{[...q.issued].reverse().map((d, i) => <li key={i}>{d.date} · {d.fileName} · {kina(d.total)}</li>)}</ul></details>}
        </div>
        <div className="rounded-lg border border-border/60 bg-white min-h-[24rem] overflow-hidden" data-tour="quote-preview">
          {html ? <iframe title="Preview" srcDoc={preview} className="w-full h-[70vh] min-h-[24rem] bg-white" /> :
            <p className="p-6 text-sm text-muted-foreground">{sub === 'estimate' ? 'Nothing to price yet. Fill step 1 (Rough estimate) or bring in the SketchUp model.' : 'Add a variation to see it here.'}</p>}
        </div>
      </div>
    </div>
  );
}

function EstimateEditor({ q, set, rough, name }: { state: AppState; q: QuoteDocs; set: (p: Partial<QuoteDocs>) => void; rough: ReturnType<typeof roughPrice>; name: string }) {
  const [note, setNote] = useState('');
  const pickRef = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState('');
  const fromFolder = async () => {
    setNote('');
    const ws = await workspaceInfo();
    if (!ws.ready) { setNote(ws.missing ? 'Your wXp folder was moved or renamed: pick it again in File ▸ wXp folder.' : 'Choose your wXp folder first (File ▸ wXp folder).'); return; }
    const files = await projectViews(name, true);
    if (!files.length) { setNote(`No pictures in Projects ▸ ${name} ▸ views yet. In SketchUp: wXp panel ▸ Take-off ▸ Export views.`); return; }
    const views = { ...q.views };
    let n = 0;
    for (const s of VIEW_SLOTS) {
      const f = files.find(f => f.name.toLowerCase().startsWith(s.id)) || files.find(f => s.match.test(f.name));
      if (f) { views[s.id] = (await saveFile(f, f.name)).url; n++; }
    }
    set({ views });
    setNote(`${n} of ${VIEW_SLOTS.length} pictures loaded from the project folder.`);
  };
  const tt = rough ? tradeTotals(rough) : null;
  return (
    <>
      <section className="rounded-lg border border-border/60 p-3 space-y-2" data-tour="quote-views">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Pictures</h3>
          <Button size="sm" variant="outline" className="gap-1.5 h-7" onClick={fromFolder} data-tour="quote-views-folder"><FolderOpen className="w-3.5 h-3.5" />From project folder</Button>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
          {VIEW_SLOTS.map(s => <Thumb key={s.id} url={q.views[s.id]} label={s.label} onPick={() => { setSlot(s.id); pickRef.current?.click(); }} onClear={() => { const v = { ...q.views }; delete v[s.id]; set({ views: v }); }} />)}
        </div>
        <input ref={pickRef} type="file" accept="image/*" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f && slot) set({ views: { ...q.views, [slot]: (await saveFile(f, f.name)).url } }); }} />
        {note && <p className="text-[11px] text-muted-foreground">{note}</p>}
      </section>
      <section className="rounded-lg border border-border/60 p-3 space-y-1.5" data-tour="quote-trades">
        <h3 className="text-sm font-semibold">Trade totals</h3>
        {tt ? <>
          {tt.rows.map(r => <div key={r.trade} className="flex justify-between text-xs"><span>{r.label}</span><span className="tabular-nums">{kina(r.total)}</span></div>)}
          {tt.labour > 0 && <div className="flex justify-between text-xs"><span>Labour</span><span className="tabular-nums">{kina(tt.labour)}</span></div>}
          {tt.other > 0.004 && <div className="flex justify-between text-xs"><span>Freight and contingency</span><span className="tabular-nums">{kina(tt.other)}</span></div>}
          <div className="flex justify-between text-sm font-bold border-t border-border/60 pt-1"><span>Indicative total</span><span className="tabular-nums">{kina(tt.grand)}</span></div>
          <p className="text-[11px] text-muted-foreground">From step 1 Rough estimate (its Price from and Include labour switches).</p>
        </> : <p className="text-xs text-muted-foreground">Fill step 1 first.</p>}
      </section>
      <label className="block text-xs"><span className="text-muted-foreground">Notes on the estimate (one per line)</span>
        <textarea className={inCls} rows={4} value={q.estimateNotes} onChange={e => set({ estimateNotes: e.target.value })} /></label>
    </>
  );
}

function Thumb({ url, label, onPick, onClear }: { url?: string; label: string; onPick: () => void; onClear: () => void }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let live = true; if (url) resolveFileUrl(url).then(u => live && setSrc(u)); else setSrc(''); return () => { live = false; }; }, [url]);
  return (
    <div className="relative group">
      <button onClick={onPick} className="w-full aspect-[4/3] rounded-md border border-dashed border-border bg-muted/30 overflow-hidden flex items-center justify-center" title={`Pick a picture for ${label}`} aria-label={`Picture: ${label}`}>
        {src ? <img src={src} alt={label} className="w-full h-full object-cover" /> : <ImagePlus className="w-4 h-4 text-muted-foreground" />}
      </button>
      {url && <button onClick={onClear} className="absolute top-0.5 right-0.5 rounded bg-background/80 p-0.5" aria-label={`Remove ${label}`}><X className="w-3 h-3" /></button>}
      <div className="text-[10px] text-muted-foreground truncate mt-0.5">{label}</div>
    </div>
  );
}

function QuoteEditor({ q, set, grand, name }: { q: QuoteDocs; set: (p: Partial<QuoteDocs>) => void; grand: number; name: string }) {
  const pct = q.payStages.reduce((a, x) => a + (+x.pct || 0), 0);
  return (
    <div className="space-y-2" data-tour="quote-form">
      <div className="rounded-lg border border-primary/40 bg-primary/5 p-3"><div className="text-xs text-muted-foreground">Quoted price (from the BOQ)</div><div className="text-2xl font-bold tabular-nums">{kina(grand)}</div></div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs"><span className="text-muted-foreground">Quote number</span><span className="flex gap-1"><input className={inCls} value={q.quoteNo} onChange={e => set({ quoteNo: e.target.value })} />
          {/* v6.3: the next number from Business (prefix-Q-year-001), and the job moves to Quoted */}
          {!q.quoteNo.trim() && <button type="button" data-tour="quote-next-no" className="shrink-0 rounded-md border border-border/60 px-2 text-xs hover:bg-muted/60" title="Give it the next quote number (Business ▸ Settings sets the prefix)" onClick={() => { const no = nextDocNumber('quote', name, name); set({ quoteNo: no }); syncJobQuote(name, { quoteNo: no, quoteAmount: grand }); }}>Next no.</button>}</span></label>
        <label className="text-xs"><span className="text-muted-foreground">Valid for (days)</span><input className={inCls} type="number" min={1} value={q.validityDays} onChange={e => set({ validityDays: Math.max(1, +e.target.value || 30) })} /></label>
      </div>
      <label className="block text-xs"><span className="text-muted-foreground">Scope of work</span><textarea className={inCls} rows={3} value={q.scope} onChange={e => set({ scope: e.target.value })} /></label>
      <label className="block text-xs"><span className="text-muted-foreground">Included (one per line)</span><textarea className={inCls} rows={3} value={q.inclusions} onChange={e => set({ inclusions: e.target.value })} /></label>
      <label className="block text-xs"><span className="text-muted-foreground">Not included (one per line)</span><textarea className={inCls} rows={3} value={q.exclusions} onChange={e => set({ exclusions: e.target.value })} /></label>
      <section className="space-y-1" data-tour="quote-paystages">
        <div className="text-xs font-semibold">Payment stages <span className={pct === 100 ? 'text-muted-foreground' : 'text-amber-600'}>({pct}%{pct === 100 ? '' : ', should add up to 100%'})</span></div>
        {q.payStages.map((s, i) => (
          <div key={i} className="flex gap-1.5">
            <input className={inCls} value={s.label} aria-label="Stage" onChange={e => set({ payStages: q.payStages.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
            <input className={`${inCls} w-20`} type="number" value={s.pct} aria-label="Percent" onChange={e => set({ payStages: q.payStages.map((x, j) => (j === i ? { ...x, pct: +e.target.value || 0 } : x)) })} />
            <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Remove stage" onClick={() => set({ payStages: q.payStages.filter((_, j) => j !== i) })}><Trash2 className="w-3.5 h-3.5" /></Button>
          </div>
        ))}
        <Button size="sm" variant="ghost" className="gap-1 h-7" onClick={() => set({ payStages: [...q.payStages, { label: '', pct: 0 }] })}><Plus className="w-3.5 h-3.5" />Add stage</Button>
      </section>
      <section className="rounded-lg border border-border/60 p-2 grid grid-cols-2 gap-2" data-tour="quote-signed">
        <label className="text-xs col-span-2 flex items-center gap-2"><input type="checkbox" checked={q.stage === 'signed'} onChange={e => { set({ stage: e.target.checked ? 'signed' : 'quote', signedDate: e.target.checked ? q.signedDate || today() : q.signedDate }); if (e.target.checked) syncJobQuote(name, { quoteNo: q.quoteNo, quoteAmount: grand, signedAt: q.signedDate || today() }); }} />Client signed the quote (work can start)</label>
        {q.stage === 'signed' && <>
          <label className="text-xs"><span className="text-muted-foreground">Signed by</span><input className={inCls} value={q.signedBy} onChange={e => set({ signedBy: e.target.value })} /></label>
          <label className="text-xs"><span className="text-muted-foreground">Date</span><input className={inCls} type="date" value={q.signedDate} onChange={e => set({ signedDate: e.target.value })} /></label>
        </>}
      </section>
    </div>
  );
}

function VariationsEditor({ q, set, sel, setSel }: { q: QuoteDocs; set: (p: Partial<QuoteDocs>) => void; sel: string | null; setSel: (id: string | null) => void }) {
  const v = q.variations.find(x => x.id === sel);
  const upd = (p: Partial<Variation>) => set({ variations: q.variations.map(x => (x.id === sel ? { ...x, ...p } : x)) });
  const add = () => {
    const no = q.variations.reduce((a, x) => Math.max(a, x.no), 0) + 1;
    const nv: Variation = { id: `var_${Date.now().toString(36)}`, no, date: today(), title: '', desc: '', amount: 0, status: 'draft', signedBy: '', signedDate: '' };
    set({ variations: [...q.variations, nv] }); setSel(nv.id);
  };
  return (
    <div className="space-y-2" data-tour="quote-variations">
      {q.stage !== 'signed' && <p className="text-[11px] text-amber-600">Variations follow a signed quote. Tick "Client signed" in step 2 when it is signed.</p>}
      <div className="flex flex-wrap gap-1.5">
        {q.variations.map(x => (
          <button key={x.id} onClick={() => setSel(x.id)} className={`rounded-md border px-2 h-7 text-xs ${x.id === sel ? 'border-primary bg-primary/10' : 'border-border'}`}>
            V{x.no} <span className={x.status === 'signed' ? 'text-success' : 'text-muted-foreground'}>{x.status === 'signed' ? '✓' : '·'}</span>
          </button>
        ))}
        <Button size="sm" variant="outline" className="h-7 gap-1" onClick={add} data-tour="quote-variation-add"><Plus className="w-3.5 h-3.5" />New variation</Button>
      </div>
      <div className="text-xs text-muted-foreground">Signed variations: {kina(signedVariations(q))}</div>
      {v && <div className="space-y-2 rounded-lg border border-border/60 p-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs"><span className="text-muted-foreground">Title</span><input className={inCls} value={v.title} onChange={e => upd({ title: e.target.value })} /></label>
          <label className="text-xs"><span className="text-muted-foreground">Amount (K, minus for a credit)</span><input className={inCls} type="number" value={v.amount} onChange={e => upd({ amount: +e.target.value || 0 })} /></label>
        </div>
        <label className="block text-xs"><span className="text-muted-foreground">What changes</span><textarea className={inCls} rows={4} value={v.desc} onChange={e => upd({ desc: e.target.value })} /></label>
        <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={v.status === 'signed'} onChange={e => upd({ status: e.target.checked ? 'signed' : 'draft', signedDate: e.target.checked ? v.signedDate || today() : v.signedDate })} />Signed by the client</label>
        {v.status === 'signed' && <div className="grid grid-cols-2 gap-2">
          <label className="text-xs"><span className="text-muted-foreground">Signed by</span><input className={inCls} value={v.signedBy} onChange={e => upd({ signedBy: e.target.value })} /></label>
          <label className="text-xs"><span className="text-muted-foreground">Date</span><input className={inCls} type="date" value={v.signedDate} onChange={e => upd({ signedDate: e.target.value })} /></label>
        </div>}
        <Button size="sm" variant="ghost" className="gap-1 h-7 text-destructive" onClick={() => { if (confirm(`Delete variation ${v.no}?`)) { set({ variations: q.variations.filter(x => x.id !== v.id) }); setSel(null); } }}><Trash2 className="w-3.5 h-3.5" />Delete</Button>
      </div>}
    </div>
  );
}
