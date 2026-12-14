/**
 * Take-Off page (v5.5): Rough estimate → Take-off (elements + dimension-paper workings) → Summary
 * (waste, stock rounding, links to BOQ rows) → Settings (mixes, waste, constants).
 */
import { ReactNode, Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { FoldPanel } from '@/components/ui/fold-panel';
import { usePanelFold } from '@/lib/panelFold';
import { useTourReveal } from '@/lib/tour';
import { AppState } from '@/types';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ArrowDown, ArrowLeft, ArrowUp, Calculator, ChevronDown, ChevronRight, Copy, Link2, ListPlus, PanelLeftClose, PanelLeftOpen, Plus, Ruler, Settings2, Trash2, Unlink, ClipboardCheck, ShieldCheck, Box, FileText } from 'lucide-react';
import { computeTakeoff, upgradeTakeoff } from '@/takeoff/engine';
import { CONS_RULES, consRulesFor } from '@/takeoff/consumables';
import CheckPanel from '@/components/TakeoffCheck';
import { KINDS, kindById, Field, RowsField } from '@/takeoff/kinds';
import { DEFAULT_CONSTANTS, MIXES, MIX_PRESETS, MIX_USES, SumRow, TakeoffState, TOElement, TOLine, TRADES, TradeId, tradeLabel } from '@/takeoff/model';
import { elementOrder } from '@/takeoff/elements';
import { addRowsToBoq, flagMissingPrices, linkedItems, setItemLink } from '@/takeoff/boq';
import { newestTakeoffFile, workspaceInfo } from '@/platform/workspace';
const SketchupImport = lazy(() => import('@/components/SketchupImport'));
const QuotePanel = lazy(() => import('@/components/QuotePanel'));
import { buildRoughModel, priceTakeoff, roughSource, ROUGH_DEFAULTS, ROUGH_FIELDS, RoughInputs } from '@/takeoff/rough';

type Tab = 'rough' | 'takeoff' | 'summary' | 'check' | 'quote' | 'settings';
/** Measured amounts: counts as whole numbers (107.143 no reads as 107 no), the rest to 2 decimals */
const fmtM = (n: number, unit: string) => fmt(n, /^(no|nr|pcs?|each|ea|sets?|lengths?|bags?|sheets?|rolls?)$/i.test(unit.trim()) ? 0 : 2);
const fmt = (n: number, d = 3) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString(undefined, { maximumFractionDigits: d });
/** v6.1 (note 9): "1 roll", not "1 rolls" */
const unitFor = (n: number, u: string) => (Math.abs(n - 1) < 1e-9 && /[^s]s$/.test(u) && !/^(pairs|boxes)$/.test(u) ? u.slice(0, -1) : Math.abs(n - 1) < 1e-9 && u === 'boxes' ? 'box' : u);
const kina = (n: number) => `K${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const newId = () => `te_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const defaultsFor = (kind: string) => Object.fromEntries(kindById(kind)!.fields.map(f => [f.k, JSON.parse(JSON.stringify(f.def))]));
const inputCls = 'h-8 w-full rounded-md border border-border bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary';

export default function TakeoffPage({ state, onChange, toolbar }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  /** v5.6: the page tools (Calc, Split View, Print) sit on the same row as the steps, so there is one row fewer. */
  toolbar?: ReactNode;
}) {
  // v6.1: inputs saved by older versions are brought up to date as they are read (nothing is lost)
  const t = useMemo(() => upgradeTakeoff(state.takeoff), [state.takeoff]);
  const result = useMemo(() => computeTakeoff(t), [t]);
  const [tab, setTab] = useState<Tab>(t.elements.length ? 'takeoff' : 'rough');
  const [sel, setSel] = useState<string | null>(t.elements[0]?.id ?? null);
  const phone = state.viewMode === 'mobile';
  const setT = (next: TakeoffState) => onChange({ takeoff: next });
  const setElements = (elements: TOElement[]) => setT({ ...t, elements });
  // v6.2 Update from SketchUp: a newer take-off file in the project folder lights the button (never prompts)
  const [suOpen, setSuOpen] = useState(false);
  const [suNewer, setSuNewer] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const i = await workspaceInfo();
      if (!i.ready) return;
      const f = await newestTakeoffFile(state.project?.name || 'Untitled Project');
      if (live) setSuNewer(!!f && (!t.sketchup?.lastModified || f.lastModified > t.sketchup.lastModified + 500));
    })().catch(() => { /* no folder */ });
    return () => { live = false; };
  }, [state.project?.name, t.sketchup?.lastModified, suOpen]);
  // v5.7 Page Help tour: open the step / element / list a tour step points at
  const [quoteSub, setQuoteSub] = useState<'estimate' | 'quote' | 'variations' | null>(null);
  useTourReveal(a => {
    if (a.startsWith('takeoff:tab:')) setTab(a.slice(12) as Tab);
    else if (a.startsWith('quote:')) { setTab('quote'); setQuoteSub(a.slice(6) as 'estimate' | 'quote' | 'variations'); }
    else if (a === 'takeoff:list') { setTab('takeoff'); if (phone) setSel(null); }
    else if (a === 'takeoff:element') { setTab('takeoff'); if (t.elements[0] && !t.elements.some(e => e.id === sel)) setSel(t.elements[0].id); }
  });

  const addElement = (kind: string) => {
    const k = kindById(kind)!;
    const count = t.elements.filter(e => e.kind === kind).length;
    // v6.1 (note 25g): a second Painting would count the same walls twice
    if (k.single && count && !confirm(`This take-off already has ${k.label}. It works from every wall, ceiling and trim, so a second one would count them twice. Add another anyway?`)) return;
    const el: TOElement = { id: newId(), kind, name: count ? `${k.label} ${count + 1}` : k.label, on: true, params: defaultsFor(kind) };
    setElements([...t.elements, el]);
    setSel(el.id);
    setTab('takeoff');
  };

  // v5.6: the three working steps are numbered so the order is obvious; Settings is a gear on its own.
  const steps: { id: Tab; n: number; label: string; short?: string; tip: string; icon: typeof Ruler }[] = [
    { id: 'rough', n: 1, label: 'Rough estimate', short: 'Rough', tip: 'A quick budget price from a few answers', icon: Calculator },
    { id: 'takeoff', n: 2, label: 'Measure', tip: 'Measure each part of the building (slab, walls, roof…)', icon: Ruler },
    { id: 'summary', n: 3, label: 'Summary & BOQ', short: 'Summary', tip: 'Totals with waste and stock lengths, then send them to the BOQ', icon: ClipboardCheck },
    { id: 'check', n: 4, label: 'Check', tip: 'Project Check: things to fix before the BOQ goes out, a review pack and review notes', icon: ShieldCheck },
    { id: 'quote', n: 5, label: 'Client & quote', short: 'Quote', tip: 'Indicative estimate (client pack with pictures), the formal quote and variations, as PDFs', icon: FileText },
  ];
  const items = result.summary.filter(r => !r.info).length;
  return (
    <div className="flex-1 min-h-0 flex flex-col" data-testid="takeoff-page">
      {/* v6.1 (note 6): on the phone the steps wrap onto two lines, so Settings is never off the edge */}
      <div className={`flex items-center gap-1 gap-y-1 px-2 py-1.5 border-b border-border/60 bg-card/40 shrink-0 [&>*]:shrink-0 flex-wrap`} role="tablist" aria-label="Take-off steps" data-tour="takeoff-steps">
        {steps.map((x, i) => (
          <div key={x.id} className="flex items-center">
            {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 mx-0.5" aria-hidden />}
            <button onClick={() => setTab(x.id)} aria-pressed={tab === x.id} role="tab" aria-selected={tab === x.id} title={x.tip} data-tour={`takeoff-step-${x.id}`}
              className={`flex items-center gap-1.5 rounded-md pl-1.5 pr-2.5 h-8 text-xs font-semibold whitespace-nowrap ${tab === x.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}>
              <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${tab === x.id ? 'bg-primary-foreground/20' : 'bg-muted'}`}>{x.n}</span>
              {phone && x.short ? x.short : x.label}
            </button>
          </div>
        ))}
        <button onClick={() => setTab('settings')} aria-pressed={tab === 'settings'} role="tab" aria-selected={tab === 'settings'} title="Concrete mixes, waste % and constants" data-tour="takeoff-settings"
          className={`ml-2 flex items-center gap-1.5 rounded-md px-2.5 h-8 text-xs font-semibold whitespace-nowrap border border-border/60 ${tab === 'settings' ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}>
          <Settings2 className="w-3.5 h-3.5" />Settings
        </button>
        <div className="ml-auto flex items-center gap-1 pl-2">
          {!phone && <span className="text-[11px] text-muted-foreground px-1.5" data-tour="takeoff-count">{t.elements.length} element{t.elements.length === 1 ? '' : 's'} · {items} item{items === 1 ? '' : 's'}</span>}
          <Button size="sm" variant={suNewer ? 'default' : 'outline'} className="h-8 gap-1 relative" onClick={() => setSuOpen(true)} title="Update from SketchUp: bring in the take-off file exported by the wXp SketchUp extension" data-tour="takeoff-sketchup">
            <Box className="w-3.5 h-3.5" />{phone ? 'SketchUp' : 'Update from SketchUp'}
            {suNewer && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-background" aria-label="newer file" />}
          </Button>
          {tab === 'takeoff' && <AddMenu onAdd={addElement} have={t.elements} />}
          {toolbar && <><span className="w-px h-5 bg-border mx-1" aria-hidden />{toolbar}</>}
        </div>
      </div>
      <div key={phone ? `${tab}:${sel}` : tab} className="flex-1 min-h-0 overflow-auto">
        {tab === 'rough' && <RoughPanel state={state} t={t} setT={setT} goTakeoff={() => { setTab('takeoff'); }} />}
        {tab === 'takeoff' && <TakeoffPanel t={t} result={result} sel={sel} setSel={setSel} setElements={setElements} phone={phone} onAdd={addElement} />}
        {tab === 'check' && <CheckPanel state={state} t={t} result={result} onChange={onChange} setT={setT} goElement={(id) => { setSel(id); setTab('takeoff'); }} goTab={(x) => setTab(x as Tab)} />}
        {tab === 'summary' && <SummaryPanel state={state} rows={result.summary} onChange={onChange} phone={phone} />}
        {tab === 'quote' && <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}><QuotePanel state={state} t={t} onChange={onChange} sub={quoteSub} setSub={setQuoteSub} /></Suspense>}
        {tab === 'settings' && <SettingsPanel t={t} setT={setT} />}
      </div>
      {suOpen && <Suspense fallback={null}><SketchupImport open={suOpen} onOpenChange={setSuOpen} state={state} t={t} onChange={onChange} /></Suspense>}
    </div>
  );
}

/* ------------------------------------------------------------------ add menu */
function AddMenu({ onAdd, have = [] }: { onAdd: (kind: string) => void; have?: TOElement[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="h-8 gap-1" data-tour="takeoff-add"><Plus className="w-3.5 h-3.5" />Add element</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto w-72">
        {TRADES.map(tr => {
          const ks = KINDS.filter(k => k.trade === tr.id && k.id !== 'manual' && k.id !== 'sketchup');
          if (!ks.length) return null;
          return (
            <div key={tr.id}>
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">{tr.label}</DropdownMenuLabel>
              {ks.map(k => (
                <DropdownMenuItem key={k.id} onClick={() => onAdd(k.id)} className="flex flex-col items-start gap-0">
                  <span className="text-sm">{k.label}{k.single && have.some(e => e.kind === k.id) && <span className="ml-1.5 text-[10px] rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1">already added</span>}</span><span className="text-[11px] text-muted-foreground leading-tight">{k.blurb}</span>
                </DropdownMenuItem>
              ))}
            </div>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onAdd('manual')}><ListPlus className="w-4 h-4 mr-2" />Manual take-off lines</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* --------------------------------------------------------------- take-off tab */
function TakeoffPanel({ t, result, sel, setSel, setElements, phone, onAdd }: {
  t: TakeoffState; result: ReturnType<typeof computeTakeoff>; sel: string | null; setSel: (id: string | null) => void;
  setElements: (e: TOElement[]) => void; phone: boolean; onAdd: (kind: string) => void;
}) {
  // On a computer the first element opens by itself, so the right side is never empty (the phone shows the list first).
  const selected = t.elements.find(e => e.id === sel) || (phone ? null : t.elements[0] || null);
  const [listFolded, setListFolded] = usePanelFold('takeoff.elements');
  const update =(el: TOElement) => setElements(t.elements.map(e => e.id === el.id ? el : e));
  const move = (id: string, dir: -1 | 1) => { const i = t.elements.findIndex(e => e.id === id), j = i + dir; if (j < 0 || j >= t.elements.length) return; const a = [...t.elements]; [a[i], a[j]] = [a[j], a[i]]; setElements(a); };
  const remove = (id: string) => { setElements(t.elements.filter(e => e.id !== id)); if (sel === id) setSel(null); };
  const duplicate = (el: TOElement) => { const c = { ...JSON.parse(JSON.stringify(el)), id: newId(), name: `${el.name} (copy)` }; setElements([...t.elements, c]); setSel(c.id); };

  if (!t.elements.length) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Ruler className="w-10 h-10 mx-auto text-primary" />
      <h2 className="text-lg font-semibold">Start the take-off</h2>
      <p className="text-sm text-muted-foreground">Build it from a Rough Estimate, or add elements one by one: slab or stumps, walls, doors & windows, roof sections, stairs, plumbing, electrical and more. Every element shows its working like dimension paper.</p>
      <div className="flex justify-center gap-2"><AddMenu onAdd={onAdd} have={t.elements} /></div>
    </div>
  );
  const list = (
    <nav aria-label="Take-off elements" className="space-y-3 p-2" data-tour="takeoff-elements">
      {TRADES.map(tr => {
        const els = t.elements.filter(e => (kindById(e.kind)?.trade ?? 'carpentry') === tr.id);
        if (!els.length) return null;
        return (
          <div key={tr.id}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1 pb-1">{tr.label}</div>
            <div className="space-y-1">
              {els.map(e => {
                const n = (result.byElement[e.id] || []).length;
                const err = result.errors.find(x => x.elementId === e.id);
                return (
                  <div key={e.id} className={`group flex items-center gap-2 rounded-lg border px-2 py-1.5 cursor-pointer ${selected?.id === e.id ? 'border-primary bg-primary/10' : 'border-border/60 hover:bg-muted/40'} ${e.on ? '' : 'opacity-50'}`}
                    onClick={() => setSel(e.id)} data-element={e.kind}>
                    <Switch checked={e.on} onCheckedChange={v => update({ ...e, on: v })} onClick={ev => ev.stopPropagation()} aria-label={`Include ${e.name}`} className="inline-touch scale-75" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{e.name}</div>
                      <div className={`text-[11px] ${err ? 'text-destructive' : 'text-muted-foreground'}`}>{err ? `Error: ${err.message}` : `${kindById(e.kind)?.label ?? e.kind} · ${n} line${n === 1 ? '' : 's'}`}</div>
                    </div>
                    {phone && <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
  const editor = selected ? (
    <ElementEditor key={selected.id} el={selected} all={t.elements} phone={phone} lines={result.byElement[selected.id] || []} onChange={update}
      onDelete={() => remove(selected.id)} onDuplicate={() => duplicate(selected)} onMove={d => move(selected.id, d)} onBack={phone ? () => setSel(null) : undefined} />
  ) : <div className="p-6 text-sm text-muted-foreground">Pick an element on the left to see and edit its measurements.</div>;

  if (phone) return selected ? editor : list;
  return (
    <div className="flex h-full min-h-0">
      {listFolded ? (
        <button onClick={() => setListFolded(false)} title="Open the element list" aria-label="Open the element list" data-testid="takeoff-list-open" data-tour="takeoff-list-fold"
          className="w-9 shrink-0 border-r border-border/60 bg-muted/20 hover:bg-muted/50 flex flex-col items-center gap-2 pt-2 text-muted-foreground hover:text-foreground">
          <PanelLeftOpen className="w-4 h-4" />
          <span className="text-[10px] font-bold uppercase tracking-widest [writing-mode:vertical-rl]">Elements ({t.elements.length})</span>
        </button>
      ) : (
        <div className="w-72 shrink-0 border-r border-border/60 flex flex-col min-h-0">
          <div className="flex items-center justify-between h-9 px-3 border-b border-border/50 bg-muted/30 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Elements ({t.elements.length})</span>
            <button onClick={() => setListFolded(true)} title="Fold the list away to give the measurements more room" aria-label="Fold the element list away" data-testid="takeoff-list-fold" data-tour="takeoff-list-fold"
              className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"><PanelLeftClose className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">{list}</div>
        </div>
      )}
      <div className="flex-1 min-w-0 overflow-y-auto">{editor}</div>
    </div>
  );
}

function ElementEditor({ el, all, phone, lines, onChange, onDelete, onDuplicate, onMove, onBack }: {
  el: TOElement; all: TOElement[]; phone: boolean; lines: TOLine[]; onChange: (e: TOElement) => void; onDelete: () => void; onDuplicate: () => void; onMove: (d: -1 | 1) => void; onBack?: () => void;
}) {
  const kind = kindById(el.kind);
  if (!kind) return <div className="p-4 text-sm">Unknown element type “{el.kind}”.</div>;
  const setP = (k: string, v: any) => onChange({ ...el, params: { ...el.params, [k]: v } });
  const p = el.params || {};
  const cons = consRulesFor(el.kind);
  const plain = kind.fields.filter(f => f.t !== 'rows' && (!f.when || f.when(p))) as Field[];
  return (
    <div className="p-3 sm:p-4 space-y-4 max-w-5xl" data-tour="takeoff-editor">
      <div className="flex items-start gap-2 flex-wrap">
        {onBack && <Button variant="ghost" size="sm" className="h-9 gap-1" onClick={onBack}><ArrowLeft className="w-4 h-4" />Elements</Button>}
        <div className="flex-1 min-w-[12rem]">
          <input aria-label="Element name" value={el.name} onChange={e => onChange({ ...el, name: e.target.value })} className="text-lg font-semibold bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none w-full" />
          <div className="text-xs text-muted-foreground">{kind.label} · {tradeLabel(kind.trade)} — {kind.blurb}</div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move up" onClick={() => onMove(-1)}><ArrowUp className="w-4 h-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move down" onClick={() => onMove(1)}><ArrowDown className="w-4 h-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Duplicate element" onClick={onDuplicate}><Copy className="w-4 h-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="Delete element" onClick={() => { if (confirm(`Delete “${el.name}”?`)) onDelete(); }}><Trash2 className="w-4 h-4" /></Button>
        </div>
      </div>
      {(
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" data-tour="takeoff-fields">
          {plain.map(f => <FieldInput key={f.k} f={f} v={p[f.k]} all={all} self={el.id} onChange={v => setP(f.k, v)} />)}
          {cons.length > 0 && (
            <label className="flex items-center gap-2 text-sm rounded-md border border-border/50 px-2 h-10" title={`Adds ${cons.map(r => r.desc.toLowerCase()).join(', ')} from this element's own quantities. Rates are in Settings.`} data-tour="takeoff-consumables">
              <Switch className="inline-touch" checked={p.consumables !== false} onCheckedChange={v => setP('consumables', v)} aria-label="Consumables" />Consumables ({cons.length})
            </label>
          )}
        </div>
      )}
      {kind.fields.filter((f): f is RowsField => f.t === 'rows' && (!f.when || f.when(p))).map(f => <RowsEditor key={f.k} f={f} rows={p[f.k] || []} all={all} self={el.id} phone={phone} onChange={v => setP(f.k, v)} />)}
      <Workings lines={lines} />
    </div>
  );
}

/** v6.1: drop-down of other elements of the right kinds (stores the id; blank = the default). */
function RefSelect({ f, v, all, self, onChange, cls, blank }: { f: Field; v: any; all: TOElement[]; self: string; onChange: (v: any) => void; cls: string; blank?: string }) {
  const pool = all.filter(e => (f.ref || []).includes(e.kind) && e.id !== self);
  const cur = String(v ?? '');
  const known = !cur || pool.some(e => e.id === cur);
  return (
    <select className={cls} value={known ? cur : ''} onChange={e => onChange(e.target.value)} aria-label={f.l}>
      <option value="">{blank ?? (f.def === '' ? '— default —' : '—')}</option>
      {pool.map(e => <option key={e.id} value={e.id}>{e.name}{e.on === false ? ' (off)' : ''}</option>)}
    </select>
  );
}

function FieldInput({ f, v, all, self, onChange }: { f: Field; v: any; all: TOElement[]; self: string; onChange: (v: any) => void }) {
  const val = v ?? f.def;
  if (f.t === 'bool') return (
    <label className="flex items-center gap-2 text-sm rounded-md border border-border/50 px-2 h-10" data-help={f.tip}>
      <Switch className="inline-touch" checked={!!val} onCheckedChange={onChange} aria-label={f.l} />{f.l}
    </label>
  );
  return (
    <label className="block text-xs" data-help={f.tip}>
      <span className="text-muted-foreground">{f.l}{f.u ? ` (${f.u})` : ''}</span>
      {f.t === 'ref' ? (
        <RefSelect f={f} v={val} all={all} self={self} onChange={onChange} cls={inputCls} blank={f.k === 'slab' ? '— none: type the length —' : undefined} />
      ) : f.t === 'sel' ? (
        <select className={inputCls} value={val} onChange={e => onChange(e.target.value)} aria-label={f.l}>{(f.opts || []).map(o => <option key={o} value={o}>{o === 'preset' ? 'Preset (from Settings)' : o}</option>)}</select>
      ) : f.t === 'text' ? (
        <input className={inputCls} value={val ?? ''} onChange={e => onChange(e.target.value)} aria-label={f.l} />
      ) : (
        <NumInput value={val} onChange={onChange} label={f.l} />
      )}
      {f.hint && <span className="text-[10px] text-muted-foreground">{f.hint}</span>}
    </label>
  );
}

/** Number box that lets you type "0." or "" without jumping. */
function NumInput({ value, onChange, label, cls }: { value: number; onChange: (n: number) => void; label: string; cls?: string }) {
  const [txt, setTxt] = useState<string | null>(null);
  return <input inputMode="decimal" aria-label={label} className={cls || inputCls} value={txt ?? (value ?? '')}
    onFocus={() => setTxt(String(value ?? ''))} onBlur={() => setTxt(null)}
    onChange={e => { setTxt(e.target.value); const n = parseFloat(e.target.value); onChange(Number.isFinite(n) ? n : 0); }} />;
}

/**
 * v6.1 (note 39): the one row editor every element uses. Each row has its own choices; the main ones sit in
 * the table and the rest in the row's "More options" fold. Rows can be copied (copy from previous), moved
 * and removed. On the phone every row is a card.
 */
function RowsEditor({ f, rows, all, self, phone, onChange }: { f: RowsField; rows: Record<string, any>[]; all: TOElement[]; self: string; phone: boolean; onChange: (r: Record<string, any>[]) => void }) {
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const blank = () => Object.fromEntries(f.cols.map(c => [c.k, c.def]));
  const set = (i: number, k: string, v: any) => onChange(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const main = f.cols.filter(c => !c.more), more = f.cols.filter(c => c.more);
  const shown = (c: Field, r: Record<string, any>) => !c.when || c.when({ ...blank(), ...r });
  const copy = (i: number) => { const a = [...rows]; a.splice(i + 1, 0, JSON.parse(JSON.stringify(rows[i]))); onChange(a); };
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= rows.length) return; const a = [...rows]; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  // A new row copies the last one (the common case: one more of the same), or the defaults when there is none.
  const addRow = () => onChange([...rows, rows.length ? { ...JSON.parse(JSON.stringify(rows[rows.length - 1])) } : blank()]);
  const cell = (c: Field, r: Record<string, any>, i: number, wide = false) => {
    if (!shown(c, r)) return <span className="text-muted-foreground/50 text-xs px-1">—</span>;
    const v = r[c.k] ?? c.def, cls = `h-8 w-full ${wide ? '' : c.t === 'sel' || c.t === 'ref' ? 'min-w-[7rem]' : c.t === 'text' ? 'min-w-[5.5rem]' : 'min-w-[4.5rem]'} rounded border border-border/60 bg-background px-1.5 text-sm`;
    if (c.t === 'bool') return <input type="checkbox" checked={!!v} onChange={e => set(i, c.k, e.target.checked)} aria-label={c.l} className="w-4 h-4" />;
    if (c.t === 'ref') return <RefSelect f={c} v={v} all={all} self={self} onChange={x => set(i, c.k, x)} cls={cls} />;
    if (c.t === 'sel') return <select className={cls} value={v} onChange={e => set(i, c.k, e.target.value)} aria-label={c.l}>{(c.opts || []).map(o => <option key={o}>{o}</option>)}</select>;
    if (c.t === 'text') return <input className={cls} value={v ?? ''} onChange={e => set(i, c.k, e.target.value)} aria-label={c.l} />;
    return <NumInput value={v} onChange={n => set(i, c.k, n)} label={c.l} cls={cls} />;
  };
  const actions = (i: number) => (
    <div className="flex items-center gap-0.5 justify-end">
      {more.length > 0 && <Button variant={open[i] ? 'secondary' : 'ghost'} size="sm" className="h-8 px-1.5 text-[11px] gap-0.5" aria-expanded={!!open[i]} aria-label="More options" title="More options for this row" onClick={() => setOpen(o => ({ ...o, [i]: !o[i] }))} data-tour="row-more"><ChevronDown className={`w-3.5 h-3.5 transition-transform ${open[i] ? 'rotate-180' : ''}`} />More</Button>}
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Copy row" title="Copy this row" onClick={() => copy(i)} data-tour="row-copy"><Copy className="w-3.5 h-3.5" /></Button>
      {!phone && <Button variant="ghost" size="icon" className="h-8 w-7" aria-label="Move row up" onClick={() => move(i, -1)}><ArrowUp className="w-3.5 h-3.5" /></Button>}
      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="w-3.5 h-3.5" /></Button>
    </div>
  );
  const moreGrid = (r: Record<string, any>, i: number) => (
    <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 p-2 rounded-md bg-muted/30">
      {more.filter(c => shown(c, r)).map(c => (
        <label key={c.k} className={`text-[11px] ${c.t === 'bool' ? 'flex items-center gap-2 self-end h-8' : 'flex flex-col gap-0.5'}`} data-help={c.tip}>
          {c.t === 'bool' ? <>{cell(c, r, i, true)}<span>{c.l}</span></> : <><span className="text-muted-foreground leading-tight">{c.l}</span>{cell(c, r, i, true)}</>}
        </label>
      ))}
    </div>
  );
  return (
    <div className="rounded-lg border border-border/60" data-tour="takeoff-rows">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border/60">
        <div className="min-w-0" data-help={f.tip}><span className="text-sm font-semibold">{f.l}</span>{f.hint && <div className="text-[11px] text-muted-foreground leading-snug">{f.hint}</div>}</div>
        <Button size="sm" variant="outline" className="h-8 gap-1 shrink-0" onClick={addRow} title="Adds a copy of the last row (or a blank row)"><Plus className="w-3.5 h-3.5" />Add row</Button>
      </div>
      {phone ? (
        <div className="divide-y divide-border/40">
          {rows.map((r, i) => (
            <div key={i} className="p-2 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {main.filter(c => shown(c, r)).map(c => <label key={c.k} className="text-[11px] flex flex-col gap-0.5" data-help={c.tip}><span className="text-muted-foreground">{c.l}</span>{cell(c, r, i, true)}</label>)}
              </div>
              {actions(i)}
              {open[i] && moreGrid(r, i)}
            </div>
          ))}
          {!rows.length && <div className="px-3 py-3 text-xs text-muted-foreground">No rows yet — Add row.</div>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-[11px] text-muted-foreground text-left">{main.map(c => <th key={c.k} className="px-1.5 py-1 font-medium whitespace-nowrap" data-help={c.tip}>{c.l}</th>)}<th /></tr></thead>
            {rows.map((r, i) => (
              <tbody key={i} className="border-t border-border/40">
                <tr>
                  {main.map(c => <td key={c.k} className="px-1 py-1" data-help={c.tip}>{cell(c, r, i)}</td>)}
                  <td className="px-1 whitespace-nowrap">{actions(i)}</td>
                </tr>
                {open[i] && <tr><td colSpan={main.length + 1} className="px-1 pb-2">{moreGrid(r, i)}</td></tr>}
              </tbody>
            ))}
            {!rows.length && <tbody><tr><td colSpan={main.length + 1} className="px-3 py-3 text-xs text-muted-foreground">No rows yet — Add row.</td></tr></tbody>}
          </table>
        </div>
      )}
    </div>
  );
}

/** Dimension paper: Times · Dimensions · Quantity · Description, deductions marked ddt. */
function Workings({ lines }: { lines: TOLine[] }) {
  if (!lines.length) return <div className="text-sm text-muted-foreground" data-tour="takeoff-workings">No quantities yet — fill in the measurements above.</div>;
  // v5.6: one table with column headings, so every number sits under its name.
  const th = 'px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground';
  return (
    <FoldPanel id="takeoff.workings" tour="takeoff-workings" title="Workings (dimension paper)" hint="Times × dimensions = quantity. Red lines marked ddt are taken off.">
      <div className="overflow-x-auto -m-3" aria-label="Workings">
        <table className="w-full text-[12px] tabular-nums">
          <thead className="border-b border-border/60 bg-muted/20">
            <tr>
              <th className={`${th} text-right w-16`}>Times</th>
              <th className={`${th} text-left`}>Dimensions (m)</th>
              <th className={`${th} text-right w-24`}>Quantity</th>
              <th className={`${th} text-left`}>Description</th>
            </tr>
          </thead>
          {lines.map((l, i) => (
            <tbody key={i} className="border-b border-border/40 last:border-b-0">
              <tr className="bg-muted/10">
                <td colSpan={2} className="px-2 pt-2 pb-1 text-sm font-medium">
                  {l.desc}{l.size ? <span className="text-muted-foreground font-normal"> · {l.size}</span> : null}{l.info ? <span className="ml-1 text-[10px] rounded bg-muted px-1">info only</span> : null}
                </td>
                <td className="px-2 pt-2 pb-1 text-right font-mono text-sm font-semibold whitespace-nowrap text-primary">{fmt(l.net)} {l.unit}</td>
                <td className="px-2 pt-2 pb-1 text-[11px] text-muted-foreground">total</td>
              </tr>
              {l.dims.map((d, j) => (
                <tr key={j} className={d.ddt ? 'text-destructive' : 'text-muted-foreground'}>
                  <td className="px-2 py-0.5 text-right font-mono">{fmt(d.t)} ×</td>
                  <td className="px-2 py-0.5 font-mono">{d.d.map(x => fmt(x)).join(' × ')}</td>
                  <td className="px-2 py-0.5 text-right font-mono">{d.ddt ? '−' : ''}{fmt(d.q)}</td>
                  <td className="px-2 py-0.5">{d.ddt ? <span className="font-semibold">ddt </span> : ''}{d.note}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </FoldPanel>
  );
}

/* --------------------------------------------------------------- summary tab */
/** v6.4: ceiling thickness, sheets and batten grid from the SketchUp model, and the "Not in model" mark. */
function RowFacts({ r }: { r: SumRow }) {
  const d = r.detail;
  if (!d) return null;
  const facts = [d.thickness.length ? `${d.thickness.join(' / ')} mm thick` : '', d.sheets ? `${d.sheets} sheet${d.sheets === 1 ? '' : 's'} in model` : '', d.grid.length ? `battens ${d.grid.join(' / ')} grid` : ''].filter(Boolean);
  return <>
    {facts.length > 0 && <div className="text-[11px] text-muted-foreground" data-tour="takeoff-facts">{facts.join(' · ')}</div>}
    {d.missing && <span className="inline-block text-[10px] rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1">Not in model</span>}
  </>;
}
/** Which way the summary is grouped is remembered while the app is open. It only changes the view. */
let lastView: 'trade' | 'element' = 'trade';

function SummaryPanel({ state, rows, onChange, phone }: { state: AppState; rows: SumRow[]; onChange: (p: Partial<AppState>) => void; phone?: boolean }) {
  const links = linkedItems(state);
  const [showInfo, setShowInfo] = useState(false);
  const [showCons, setShowCons] = useState(true);
  const [view, setView] = useState(lastView);
  const pickView = (v: 'trade' | 'element') => { lastView = v; setView(v); };
  const visible = rows.filter(r => (showInfo || !r.info) && (showCons || !r.cons));
  const notLinked = rows.filter(r => !r.info && (showCons || !r.cons) && !links.has(r.key) && r.order > 0);
  const nCons = rows.filter(r => r.cons).length;
  // v6.2: rows that find no price get a "Price missing" entry in Prices, so pricing it once prices it everywhere
  const send = (rs: SumRow[]) => { const res = flagMissingPrices(state, addRowsToBoq(state, rs).categories, new Set(rs.map(r => r.key))); onChange({ categories: res.categories, priceDatabase: res.priceDatabase }); };
  const addAll = () => send(notLinked);
  const addOne = (r: SumRow) => send([r]);
  const unlink = (itemId: string) => onChange({ categories: setItemLink(state, itemId, undefined) });
  const orphans = state.categories.flatMap(c => c.items.filter(it => it.takeoffKey && !rows.some(r => r.key === it.takeoffKey)).map(it => ({ it, c })));
  if (!rows.length) return <div className="p-6 text-sm text-muted-foreground" data-tour="takeoff-summary">Nothing measured yet. Add elements in step 2 (Measure) or start from a Rough Estimate.</div>;
  // By element shows each group's own measured share; the order quantity and BOQ row stay those of the whole line.
  const sections: { id: string; label: string; rows: { r: SumRow; net: number; shared: boolean }[] }[] = view === 'trade'
    ? TRADES.map(tr => ({ id: tr.id, label: tr.label, rows: visible.filter(r => r.trade === tr.id).map(r => ({ r, net: r.net, shared: false })) }))
    : [...new Set(visible.flatMap(r => (r.groups || []).map(g => g.name)))].sort((a, b) => elementOrder(a) - elementOrder(b) || a.localeCompare(b))
      .map(name => ({ id: name, label: name, rows: visible.flatMap(r => (r.groups || []).filter(g => g.name === name).map(g => ({ r, net: g.net, shared: (r.groups || []).length > 1 }))) }));
  return (
    <div className="p-3 sm:p-4 space-y-3" data-tour="takeoff-summary">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-border/60 overflow-hidden" role="group" aria-label="Group the summary" data-tour="takeoff-view">
          {([['trade', 'By ASMM trade'], ['element', 'By element']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => pickView(id)} className={`h-9 px-2.5 text-xs font-semibold ${view === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>{label}</button>
          ))}
        </div>
        <Button size="sm" className="h-9 gap-1" disabled={!notLinked.length} onClick={addAll} data-tour="takeoff-add-boq"><ListPlus className="w-4 h-4" />Add {notLinked.length} to BOQ</Button>
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch className="inline-touch" checked={showInfo} onCheckedChange={setShowInfo} aria-label="Show information lines" />Show info lines (roof areas, concrete volumes, truss count)</label>
        {nCons > 0 && <label className="flex items-center gap-2 text-xs text-muted-foreground" data-tour="takeoff-show-cons"><Switch className="inline-touch" checked={showCons} onCheckedChange={setShowCons} aria-label="Show consumables" />Consumables ({nCons}): nails, screws, sealant, tape…</label>}
        <span className="text-xs text-muted-foreground ml-auto">BOQ rows linked here follow the take-off. Type over a BOQ quantity to override it.</span>
      </div>
      {orphans.length > 0 && <div className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs">{orphans.length} BOQ row{orphans.length > 1 ? 's are' : ' is'} linked to take-off items that no longer exist, so their quantity is 0: {orphans.map(o => o.it.description).join(', ')}. Re-link them in step 4 Check.</div>}
      {sections.map(sec => {
        const rs = sec.rows;
        if (!rs.length) return null;
        return (
          <section key={sec.id} className="rounded-lg border border-border/60 overflow-hidden">
            <h3 className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground bg-muted/30">{sec.label}</h3>
            {phone ? (
              <div className="divide-y divide-border/40">
                {rs.map(({ r, net, shared }) => {
                  const l = links.get(r.key);
                  return (
                    <div key={r.key} className="px-3 py-2 space-y-1" data-key={r.key}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0"><div className="text-sm font-medium">{r.desc}{r.cons && <ConsTag />}</div><div className="text-[11px] text-muted-foreground">{r.size}</div><RowFacts r={r} /></div>
                        <div className="text-sm font-mono tabular-nums font-semibold whitespace-nowrap">{r.info || shared ? `${fmtM(net, r.unit)} ${r.unit}` : `${fmt(r.order, 2)} ${unitFor(r.order, r.orderUnit)}`}</div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>{r.info ? 'info only' : shared ? `Whole line: order ${fmt(r.order, 2)} ${unitFor(r.order, r.orderUnit)}` : `Measured ${fmtM(net, r.unit)} ${r.unit}${r.wastePct ? ` + ${r.wastePct}% waste` : ''}`}</span>
                        {r.info ? null : l ? <span className="inline-flex items-center gap-1 text-primary"><Link2 className="w-3.5 h-3.5" />{l.cat.label}
                            <button className="inline-touch ml-1 p-1.5 text-muted-foreground" aria-label={`Unlink ${r.desc}`} onClick={() => unlink(l.item.id)}><Unlink className="w-3.5 h-3.5" /></button></span>
                          : <Button size="sm" variant="outline" className="h-8 px-2 text-xs gap-1" onClick={() => addOne(r)}><Plus className="w-3 h-3" />Add to BOQ</Button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-fixed min-w-[44rem]">
                <colgroup><col /><col className="w-28" /><col className="w-16" /><col className="w-28" /><col className="w-48" /></colgroup>
                <thead><tr className="text-[11px] text-muted-foreground text-left"><th className="px-3 py-1">Item</th><th className="px-2">Measured</th><th className="px-2">Waste</th><th className="px-2">Order</th><th className="px-2">BOQ</th></tr></thead>
                <tbody>
                  {rs.map(({ r, net, shared }) => {
                    const l = links.get(r.key);
                    return (
                      <tr key={r.key} className="border-t border-border/40 align-top" data-key={r.key}>
                        <td className="px-3 py-1.5"><div className="font-medium">{r.desc}{r.cons && <ConsTag />}</div><div className="text-[11px] text-muted-foreground">{r.size}{r.sources.length ? ` · from ${r.sources.map(s => s.name).join(', ')}` : ''}</div><RowFacts r={r} /></td>
                        <td className="px-2 py-1.5 font-mono tabular-nums whitespace-nowrap">{fmtM(net, r.unit)} {r.unit}</td>
                        <td className="px-2 py-1.5 font-mono tabular-nums whitespace-nowrap">{r.wastePct ? `${r.wastePct}%` : '—'}</td>
                        <td className="px-2 py-1.5 font-mono tabular-nums whitespace-nowrap font-semibold">{r.info ? '—' : <>{fmt(r.order, 2)} {unitFor(r.order, r.orderUnit)}{shared && <div className="text-[10px] font-normal text-muted-foreground">whole line</div>}</>}</td>
                        <td className="px-2 py-1.5 truncate">
                          {r.info ? <span className="text-[11px] text-muted-foreground">info only</span>
                            : l ? <span className="inline-flex items-center gap-1 text-xs text-primary"><Link2 className="w-3.5 h-3.5" />{l.cat.label}{l.item.overrides.qty !== undefined && <span className="text-amber-600"> (qty typed over)</span>}
                                <button className="ml-1 text-muted-foreground hover:text-destructive" aria-label={`Unlink ${r.desc}`} onClick={() => unlink(l.item.id)}><Unlink className="w-3.5 h-3.5" /></button></span>
                              : <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1" onClick={() => addOne(r)}><Plus className="w-3 h-3" />Add</Button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const ConsTag = () => <span className="ml-1.5 align-middle text-[10px] font-normal rounded bg-muted px-1 text-muted-foreground" title="A consumable worked out from the element's own quantities. Switch off per element, or per trade in Settings.">consumable</span>;

/* -------------------------------------------------------------- settings tab */
function SettingsPanel({ t, setT }: { t: TakeoffState; setT: (t: TakeoffState) => void }) {
  const s = t.settings;
  const set = (p: Partial<typeof s>) => setT({ ...t, settings: { ...s, ...p } });
  const constLabels: Record<string, string> = {
    dryVolume: 'Dry volume factor', cementDensity: 'Cement density (kg/m³)', bagKg: 'Cement bag (kg)', workingSpace: 'Excavation working space (m)', bulking: 'Spoil bulking factor',
    studSpacing: 'Stud spacing (m)', nogRows: 'Noggin rows', timberLen: 'Framing stock length (m)', longLen: 'Long timber stock length (m)', sheetM2: 'Sheet size (m²)',
    meshSheetM2: 'Mesh sheet (m²)', membraneRollM2: 'Membrane roll (m²)', chairM2: 'm² per bar chair', chairsPerBag: 'Bar chairs per bag', barLen: 'Bar / pipe stock length (m)', formplyM2: 'Formply sheet (m²)',
    purlinSpacing: 'Purlin spacing (m)', trussSpacing: 'Truss spacing (m)', battenSpacing: 'Ceiling batten spacing (m)', sisalationRollM2: 'Sisalation roll (m²)', chickenWireRollM2: 'Chicken wire roll (m²)', strapRollM: 'Strap brace roll (m)',
    ridgeCapLen: 'Ridge cap cover (m)', mouldLen: 'Flashing / mould cover (m)', gutterLen: 'Gutter length (m)', pipeLen: 'DWV pipe length (m)', waterPipeLen: 'Water pipe length (m)', webFactor: 'Truss webs (share of chords)',
    roofScrewsM2: 'Roof screws per m²', screwsPerBox: 'Screws per box', nailsLmPerPack: 'Framing lm per nail pack', paintCoverage: 'Paint coverage (m²/L/coat)', paintCanL: 'Paint can (L)',
    tileCartonM2: 'Tile carton (m²)', adhesiveBagM2: 'm² per adhesive bag', cablePerPoint: 'Cable per point (m)', cableRollM: 'Cable roll (m)', conduitPerPoint: 'Conduit per point (m)', conduitLen: 'Conduit length (m)',
    hotPipePerFixture: 'Hot pipe per hot outlet (m)', clipSpacing: 'Pipe clip spacing (m)', ventHeight: 'Vent stack height (m)', cabSheetM2: 'Cabinet board sheet (m²)', edgingRollM: 'Edging tape roll (m)', benchLen: 'Benchtop / kick length (m)',
    blocksPerM2: 'Blocks per m²', mortarBagsPerM2: 'Mortar cement bags per m²', mortarSandM3PerM2: 'Mortar sand m³ per m²', waterPipePerFixture: 'Water pipe per fixture (m)', drainPipePerFixture: 'Drain pipe per fixture (m)',
  };
  // v5.6: constants are split into groups that fold away (folded until you open one).
  const groups: { id: string; title: string; keys: string[] }[] = [
    { id: 'concrete', title: 'Concrete, steel & earthworks', keys: ['dryVolume', 'cementDensity', 'bagKg', 'workingSpace', 'bulking', 'meshSheetM2', 'membraneRollM2', 'chairM2', 'chairsPerBag', 'barLen', 'formplyM2'] },
    { id: 'framing', title: 'Timber & framing', keys: ['studSpacing', 'nogRows', 'timberLen', 'longLen', 'strapRollM', 'nailsLmPerPack'] },
    { id: 'roof', title: 'Roofing & ceilings', keys: ['purlinSpacing', 'trussSpacing', 'webFactor', 'battenSpacing', 'sisalationRollM2', 'chickenWireRollM2', 'ridgeCapLen', 'mouldLen', 'gutterLen', 'roofScrewsM2', 'screwsPerBox'] },
    { id: 'block', title: 'Blockwork', keys: ['blocksPerM2', 'mortarBagsPerM2', 'mortarSandM3PerM2'] },
    { id: 'finish', title: 'Linings, tiles & paint', keys: ['sheetM2', 'tileCartonM2', 'adhesiveBagM2', 'paintCoverage', 'paintCanL'] },
    { id: 'services', title: 'Plumbing & electrical', keys: ['pipeLen', 'waterPipeLen', 'waterPipePerFixture', 'hotPipePerFixture', 'drainPipePerFixture', 'clipSpacing', 'ventHeight', 'cablePerPoint', 'cableRollM', 'conduitPerPoint', 'conduitLen'] },
    { id: 'joinery', title: 'Joinery (cabinets)', keys: ['cabSheetM2', 'edgingRollM', 'benchLen'] },
  ];
  const all = Object.keys(DEFAULT_CONSTANTS);
  const listed = new Set(groups.flatMap(g => g.keys));
  const others = all.filter(k => !listed.has(k));
  if (others.length) groups.push({ id: 'other', title: 'Other', keys: others });
  const changed = (k: string) => s.c[k] !== DEFAULT_CONSTANTS[k];
  // Labels can wrap to two lines; justify-end keeps every input box on the same line.
  const field = 'text-xs flex flex-col justify-end gap-1';
  return (
    <div className="p-3 sm:p-4 space-y-3 max-w-5xl">
      <FoldPanel id="takeoff.settings.concrete" tour="settings-concrete" title="Concrete" hint="Which mix ratios to use, and how concrete arrives">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(['budget', 'standard'] as const).map(m => (
              <button key={m} onClick={() => set({ mixPreset: m })} aria-pressed={s.mixPreset === m}
                className={`rounded-lg border px-3 py-2 text-left text-sm ${s.mixPreset === m ? 'border-primary bg-primary/10' : 'border-border'}`}>
                <div className="font-semibold">{m === 'budget' ? 'Budget mix' : 'Standard (up to code)'}</div>
                <div className="text-[11px] text-muted-foreground">{m === 'budget' ? 'Your lowest-cost ratios (slab 1:4:8, pads 1:10:12)' : 'Normal structural 1:2:4 (≈ 20 MPa) — engineer to confirm'}</div>
              </button>
            ))}
            <label className="flex items-center gap-2 text-sm rounded-lg border border-border px-3"><span>Supply</span>
              <select className="h-8 rounded border border-border bg-background px-2 text-sm" value={s.concreteSupply} onChange={e => set({ concreteSupply: e.target.value as any })}><option value="site">Mixed on site (cement, sand, aggregate)</option><option value="delivered">Ready-mixed delivered (m³)</option></select>
            </label>
          </div>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {MIX_USES.map(u => (
              <label key={u.id} className={field}><span className="text-muted-foreground leading-tight">{u.label}</span>
                <select className={inputCls} value={s.mixOverride[u.id] || ''} onChange={e => set({ mixOverride: { ...s.mixOverride, [u.id]: e.target.value || undefined } })}>
                  <option value="">Preset ({MIX_PRESETS[s.mixPreset][u.id]})</option>{MIXES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
      </FoldPanel>
      <FoldPanel id="takeoff.settings.framing" tour="settings-framing" title="Framing" hint="Extra studs and lintels at openings">
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm rounded-md border border-border px-3 h-10"><Switch className="inline-touch" checked={s.jackStuds} onCheckedChange={v => set({ jackStuds: v })} aria-label="Trimmer and jack studs" />Trimmer & jack studs at every opening</label>
          <label className="flex items-center gap-2 text-sm rounded-md border border-border px-3 h-10"><Switch className="inline-touch" checked={s.lintels} onCheckedChange={v => set({ lintels: v })} aria-label="Lintels" />Lintel over every door and window</label>
        </div>
      </FoldPanel>
      <FoldPanel id="takeoff.settings.waste" tour="settings-waste" title="Waste allowance per trade (%)" hint="Added on top of the measured quantity before rounding up to stock">
        <div className="grid gap-x-3 gap-y-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 items-end">
          {TRADES.filter(x => x.id !== 'prelims' && x.id !== 'cleanup').map(tr => (
            <label key={tr.id} className={field}><span className="text-muted-foreground leading-tight">{tr.label}</span>
              <NumInput value={s.waste[tr.id as TradeId] ?? 0} onChange={n => set({ waste: { ...s.waste, [tr.id]: n } })} label={`${tr.label} waste`} />
            </label>
          ))}
        </div>
      </FoldPanel>
      <FoldPanel id="takeoff.settings.cons" tour="settings-cons" title="Consumables" foldedByDefault hint="Nails, screws, sealant, tape, tie wire… worked out from each element. Switch a trade off, or change how much one pack covers.">
        <div className="space-y-3">
          {TRADES.filter(tr => CONS_RULES.some(r => r.trade === tr.id)).map(tr => {
            const off = !!s.consOff?.[tr.id];
            return (
              <div key={tr.id} className="rounded-md border border-border/50 p-2 space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium"><Switch className="inline-touch" checked={!off} onCheckedChange={v => set({ consOff: { ...s.consOff, [tr.id]: !v } })} aria-label={`${tr.label} consumables`} />{tr.label}</label>
                {!off && (
                  <div className="grid gap-x-3 gap-y-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-end">
                    {CONS_RULES.filter(r => r.trade === tr.id).map(r => {
                      const v = s.consRates?.[r.id] ?? r.per, ch = s.consRates?.[r.id] !== undefined && s.consRates[r.id] !== r.per;
                      return (
                        <label key={r.id} className={field}>
                          <span className="text-muted-foreground leading-tight">{ch && <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 mr-1 align-middle" title={`Default is ${r.per}`} />}{r.desc}: {r.unit} per {r.orderUnit.replace(/s$/, '')} ({r.size})</span>
                          <NumInput value={v} onChange={n2 => set({ consRates: { ...s.consRates, [r.id]: n2 } })} label={`${r.desc} rate`} />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <Button variant="ghost" size="sm" onClick={() => set({ consOff: {}, consRates: {} })}>Reset consumables to defaults</Button>
        </div>
      </FoldPanel>
      <div className="flex items-center justify-between pt-2" data-tour="settings-constants">
        <div>
          <h3 className="text-sm font-semibold">Constants</h3>
          <p className="text-[11px] text-muted-foreground">Stock sizes, spacings and coverage rates. Open a group to change one. A dot marks a value you changed.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => set({ c: { ...DEFAULT_CONSTANTS } })}>Reset all to defaults</Button>
      </div>
      {groups.map(g => {
        const n = g.keys.filter(changed).length;
        return (
          <FoldPanel key={g.id} id={`takeoff.settings.c.${g.id}`} foldedByDefault title={g.title}
            hint={n ? `${n} changed from default` : `${g.keys.length} values`}>
            <div className="grid gap-x-3 gap-y-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 items-end">
              {g.keys.map(k => (
                <label key={k} className={field}>
                  <span className="text-muted-foreground leading-tight">{changed(k) && <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 mr-1 align-middle" title={`Default is ${DEFAULT_CONSTANTS[k]}`} />}{constLabels[k] || k}</span>
                  <NumInput value={s.c[k]} onChange={n2 => set({ c: { ...s.c, [k]: n2 } })} label={constLabels[k] || k} />
                </label>
              ))}
            </div>
          </FoldPanel>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- rough estimate */
function RoughPanel({ state, t, setT, goTakeoff }: { state: AppState; t: TakeoffState; setT: (t: TakeoffState) => void; goTakeoff: () => void }) {
  const inputs: RoughInputs = { ...ROUGH_DEFAULTS, ...(t.rough || {}) };
  const setI = (k: keyof RoughInputs, v: any) => setT({ ...t, rough: { ...inputs, [k]: v } });
  // v6.2: price from the quick answers or from the measured take-off (SketchUp import), labour on/off
  const source = roughSource(t);
  const labourOn = t.roughOpts?.labour ?? true;
  const setOpts = (o: Partial<NonNullable<TakeoffState['roughOpts']>>) => setT({ ...t, roughOpts: { ...t.roughOpts, ...o } });
  const model = useMemo(() => buildRoughModel(inputs), [JSON.stringify(inputs)]); // eslint-disable-line react-hooks/exhaustive-deps
  const price = useMemo(() => priceTakeoff(state, source === 'model' ? t : { ...t, elements: model }, { labour: labourOn }), [model, source, labourOn, t.elements, t.settings, state.priceDatabase, state.materials, state.costToggles]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = Array.from(new Set(ROUGH_FIELDS.map(f => f.group)));
  const floorA = inputs.L * inputs.W;
  const approve = () => {
    if (source === 'model') { setT({ ...t, roughApproved: true }); goTakeoff(); return; }
    if (t.elements.length && !confirm('Replace the current take-off elements with this rough estimate?')) return;
    setT({ ...t, elements: model, roughApproved: true });
    goTakeoff();
  };
  const seg = (on: boolean) => `px-2.5 h-7 text-xs font-semibold rounded-md ${on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60'}`;
  return (
    <div className="p-3 sm:p-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4" data-tour="rough-inputs">
        <div className="flex flex-wrap items-center gap-2" data-tour="rough-source">
          <span className="text-xs text-muted-foreground">Price from</span>
          <div className="inline-flex rounded-lg border border-border/60 p-0.5" role="group" aria-label="Price from">
            <button className={seg(source === 'answers')} aria-pressed={source === 'answers'} onClick={() => setOpts({ source: 'answers' })}>Quick answers</button>
            <button className={seg(source === 'model')} aria-pressed={source === 'model'} onClick={() => setOpts({ source: 'model' })}>Measured model{t.elements.some(e => e.kind === 'sketchup') ? ' (SketchUp)' : ''}</button>
          </div>
        </div>
        {source === 'model' ? (
          <p className="text-sm text-muted-foreground">The price comes from everything measured in step 2{t.sketchup ? `, including the SketchUp model (${t.sketchup.fileName})` : ''}. {t.elements.length ? '' : 'Nothing is measured yet: use Update from SketchUp or add elements.'}</p>
        ) : <>
        <p className="text-sm text-muted-foreground">Answer a few questions for a budget price. When the client approves, the same answers become the full take-off, which you then refine.</p>
        {groups.map(g => (
          <section key={g} className="space-y-2">
            <h3 className="text-sm font-semibold">{g}</h3>
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-3">
              {ROUGH_FIELDS.filter(f => f.group === g).map(f => (
                <label key={f.k} className="text-xs"><span className="text-muted-foreground">{f.l}{f.u ? ` (${f.u})` : ''}</span>
                  {f.opts ? <select className={inputCls} value={inputs[f.k] as string} onChange={e => setI(f.k, e.target.value)} aria-label={f.l}>{f.opts.map(o => <option key={o}>{o}</option>)}</select>
                    : <NumInput value={inputs[f.k] as number} onChange={n => setI(f.k, n)} label={f.l} />}
                </label>
              ))}
            </div>
          </section>
        ))}
        </>}
      </div>
      <aside className="space-y-3 lg:sticky lg:top-0 self-start">
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-1" aria-label="Rough price" data-tour="rough-price">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Rough price</div>
          <div className="text-3xl font-bold tabular-nums">{kina(price.grand)}</div>
          <div className="text-xs text-muted-foreground">Materials {kina(price.materials)}{labourOn ? ` · Labour ${kina(price.labour)}` : ''}{source === 'answers' && floorA > 0 ? ` · ${kina(price.grand / floorA)} per m² of floor` : ''}</div>
          <label className="flex items-center justify-between gap-2 pt-1 text-xs" data-tour="rough-labour">
            <span>Include labour <span className="text-muted-foreground">({state.costToggles?.labourRate ?? 0}% of materials)</span></span>
            <Switch checked={labourOn} onCheckedChange={v => setOpts({ labour: !!v })} aria-label="Include labour" />
          </label>
          <div className="text-xs text-muted-foreground">Freight and contingency follow your Cost Toggles.</div>
          {price.unpriced > 0 && <div className="text-xs text-amber-600">{price.unpriced} of {price.rows.length} items have no price in the database yet, so this price is low. Add quotes in Prices.</div>}
        </div>
        <Button className="w-full h-10 gap-2" onClick={approve} data-tour="rough-approve"><ClipboardCheck className="w-4 h-4" />{source === 'model' ? 'Client approved — go to Measure' : 'Client approved — start the take-off'}</Button>
        <details className="rounded-lg border border-border/60">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">What this price includes ({price.rows.length} items)</summary>
          <div className="max-h-80 overflow-y-auto divide-y divide-border/40">
            {price.rows.map(r => (
              <div key={r.key} className="px-3 py-1.5 text-xs flex justify-between gap-2">
                <span className="min-w-0 truncate">{r.desc} <span className="text-muted-foreground">{fmt(r.order, 2)} {r.orderUnit}</span></span>
                <span className={`tabular-nums ${r.rate ? '' : 'text-amber-600'}`}>{r.rate ? kina(r.total) : 'no price'}</span>
              </div>
            ))}
          </div>
        </details>
      </aside>
    </div>
  );
}
