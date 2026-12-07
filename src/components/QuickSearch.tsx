import { useMemo, useState, useEffect, useRef } from 'react';
import * as Cmd from '@/components/ui/command';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Layers, ClipboardList, Eye, LayoutGrid, Zap, FolderOpen, Package, Tag, Truck,
  Receipt, Link2, StickyNote, BookOpen, GitCompare, Clock, X, type LucideIcon,
} from 'lucide-react';
import { AppState, CURRENCY_FORMAT } from '../types';
import { getSavedProjects, getNotes } from '../store';
import { getConfirmedLinks } from '../myLinks';
import { HELP_TOPICS } from './HelpGuide';
import { isMac } from '../shortcuts';
import { focusRecord } from '../lib/focusRecord';
import { getSearchPriority, saveSearchPriority, SEARCH_PRIORITY_EVENT, type SearchMode } from '../lib/searchPriority';
import { getSearchHistory, addSearchHistory, removeSearchHistory, clearSearchHistory, SEARCH_HISTORY_EVENT } from '../lib/searchHistory';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const TABS: { id: string; label: string }[] = [
  { id: 'drawings', label: 'Drawing Register' },
  { id: '3dDraft', label: '3D Draft' },
  { id: 'cover', label: 'Cover Page' },
  { id: 'invoice', label: 'Invoice' },
  { id: 'rentInvoice', label: 'Rent Invoice' },
  { id: 'takeoff', label: 'Take-Off (measure the build)' },
  { id: 'timber', label: 'Timber' },
  { id: 'poster', label: 'Poster' },
  { id: 'compare', label: 'Supplier Compare' },
  { id: 'dashboard', label: 'Dashboard & Purchase Orders' },
];

type Chip = 'all' | 'functions' | 'items' | 'bq' | 'amounts' | 'files' | 'help';
const CHIPS: { id: Chip; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'functions', label: 'Functions' }, { id: 'items', label: 'Items' },
  { id: 'bq', label: 'BQ' }, { id: 'amounts', label: 'Amounts' }, { id: 'files', label: 'Files' }, { id: 'help', label: 'Help' },
];

export interface SearchAction { id: string; label: string; hint?: string; run: () => void; }

interface Entry {
  key: string; group: string; chip: Exclude<Chip, 'all' | 'amounts'>; icon: LucideIcon;
  title: string; tag?: string; sub?: string; right?: string; text: string; nums: number[]; run: () => void;
}

const lc = (...p: (string | number | undefined | null)[]) => p.filter(v => v !== undefined && v !== null && v !== '').join(' ').toLowerCase();
const nums = (...p: (number | undefined)[]) => p.filter((n): n is number => typeof n === 'number' && isFinite(n) && n !== 0);

import { scoreMatch, prepare, hasAmountHit } from '../lib/smartSearch';
import { mergedDrawings } from '../lib/sketchDrawings';

interface Props {
  open: boolean; onOpenChange: (o: boolean) => void; state: AppState;
  onGoTab: (id: string) => void; onGoPrices: () => void;
  onOpenDrawing: (id: string) => void; onOpenSketch: (id: string) => void;
  onOpenItem: (categoryId: string, itemId: string) => void;
  onLoadProject: (id: string) => void; onOpenHelp: (query: string) => void;
  actions: SearchAction[];
  onSelectVersion?: (id: string | null) => void;
}

function buildIndex(p: Props): Entry[] {
  const { state } = p;
  const E: Entry[] = [];
  p.actions.forEach(a => E.push({ key: `a-${a.id}`, group: 'Actions', chip: 'functions', icon: Zap, title: a.label, right: a.hint && isMac ? a.hint.replace(/Ctrl\+/g, '⌘').replace(/Alt\+/g, '⌥') : a.hint, text: lc('action', a.label, a.hint), nums: [], run: a.run }));
  [...state.categories.map(c => ({ id: c.id, label: `BOQ · ${c.label}` })), ...TABS].forEach(t =>
    E.push({ key: `t-${t.id}`, group: 'Go to', chip: 'functions', icon: LayoutGrid, title: t.label, text: lc('tab go', t.label, t.id), nums: [], run: () => p.onGoTab(t.id) }));
  E.push({ key: 't-prices', group: 'Go to', chip: 'functions', icon: LayoutGrid, title: 'Prices · Materials, Quotes, My Links', text: 'tab go prices price database materials quotes my links attention', nums: [], run: p.onGoPrices });

  (state.buildVersions || []).forEach(v => E.push({ key: `bv-${v.id}`, group: 'Build versions', chip: 'bq', icon: GitCompare, title: v.name,
    sub: v.description || 'Compare quantities against the base build', text: lc('build version compare', v.name, v.description), nums: [], run: () => p.onSelectVersion?.(v.id) }));
  getSavedProjects().forEach(sp => E.push({ key: `p-${sp.id}`, group: 'Projects', chip: 'files', icon: FolderOpen, title: sp.projectName || 'Untitled project',
    sub: `#${sp.projectNumber} · saved ${new Date(sp.savedAt).toLocaleDateString()}`, text: lc('project file', sp.projectName, sp.projectNumber), nums: nums(sp.projectNumber), run: () => p.onLoadProject(sp.id) }));
  mergedDrawings(state).forEach(d => E.push({ key: `d-${d.id}`, group: 'Drawings', chip: 'files', icon: Layers, title: `${d.number} ${d.title || 'Untitled'}`,
    text: lc('drawing file', d.number, d.title), nums: [], run: () => { p.onGoTab('drawings'); focusRecord('drawing', d.id); } }));
  [...(state.draftSketches || [])].sort((a, b) => a.order - b.order).forEach((s, i) => E.push({ key: `s-${s.id}`, group: '3D Draft sketches', chip: 'files', icon: Eye,
    title: `${i + 1}. ${s.title || 'Untitled sketch'}`, text: lc('sketch 3d file', s.title), nums: [], run: () => p.onOpenSketch(s.id) }));

  // v3.48 — rows priced from an auto-estimate are searchable as "estimated rates"
  const estIds = new Set((state.priceDatabase || []).filter(pe => pe.isEstimate || pe.autoCalc).map(pe => pe.id));
  state.categories.forEach(c => c.items.forEach(it => { const rsId = (it.overrides?.rateSource ?? it.rateSource)?.priceEntryId; const est = !!rsId && estIds.has(rsId); E.push({ key: `i-${it.id}`, group: 'BOQ items', chip: 'bq', icon: ClipboardList,
    title: it.description || 'Untitled item', tag: String(it.displayNo), sub: [c.label, it.size, `${it.qty} ${it.unit}`, `@ ${CURRENCY_FORMAT(it.rate)}`, est ? 'Estimated rate' : ''].filter(Boolean).join(' · '),
    right: CURRENCY_FORMAT(it.total), text: lc('boq bq item', it.displayNo, it.description, it.size, it.unit, c.label, est ? 'estimated rates estimate auto' : ''), nums: nums(it.qty, it.rate, it.total), run: () => { p.onOpenItem(c.id, it.id); focusRecord('boq', it.id); } }); }));

  (state.materials || []).forEach(m => E.push({ key: `m-${m.id}`, group: 'Materials', chip: 'items', icon: Package, title: m.name,
    sub: [m.group, m.unit, m.sizeAliases?.length ? `${m.sizeAliases.length} sizes` : ''].filter(Boolean).join(' · '),
    right: m.defaultRate ? CURRENCY_FORMAT(m.defaultRate) : undefined,
    text: lc('material', m.name, m.group, JSON.stringify(m.descriptionAliases || [])), nums: nums(m.defaultRate), run: () => { p.onGoPrices(); focusRecord('material', m.id); } }));
  (state.priceDatabase || []).forEach(pe => E.push({ key: `pr-${pe.id}`, group: 'Price database', chip: 'items', icon: Tag, title: pe.description,
    sub: [pe.size, pe.unit, pe.supplierName].filter(Boolean).join(' · '), right: CURRENCY_FORMAT(pe.rate),
    text: lc('price', pe.description, pe.size, pe.supplierName, pe.stockCode, pe.quoteRef), nums: nums(pe.rate), run: () => {
      p.onGoPrices();
      const mat = (state.materials || []).find(m => (m.priceEntryIds || []).includes(pe.id));
      const quote = mat ? null : (state.supplierQuotes || []).find(q => q.items.some((x: { id: string }) => x.id === pe.id));
      if (mat) focusRecord('material', mat.id); else if (quote) focusRecord('quote', quote.id);
    } }));
  (state.supplierQuotes || []).forEach(q => E.push({ key: `q-${q.id}`, group: 'Suppliers & quotes', chip: 'items', icon: Truck, title: q.supplierName,
    sub: [q.quotationNumber || q.quoteRef, q.date, `${q.items.length} lines`].filter(Boolean).join(' · '),
    text: lc('supplier quote', q.supplierName, q.quoteRef, q.quotationNumber, q.salesperson), nums: [], run: () => { p.onGoPrices(); focusRecord('quote', q.id); } }));
  // Individual quote lines, so typing a material name (e.g. "vis") also finds the quotes it appears in
  (state.supplierQuotes || []).forEach(q => q.items.forEach(it => E.push({ key: `ql-${q.id}-${it.id}`, group: 'Suppliers & quotes', chip: 'items', icon: Truck,
    title: it.description, sub: [it.size, it.unit, q.supplierName, q.quotationNumber || q.quoteRef, q.date].filter(Boolean).join(' · '), right: CURRENCY_FORMAT(it.rate),
    text: lc('quote line', it.description, it.size, it.stockCode, q.supplierName, q.quotationNumber, q.quoteRef), nums: nums(it.rate), run: () => { p.onGoPrices(); focusRecord('quoteLine', it.id, q.id); } })));
  getConfirmedLinks().forEach(l => E.push({ key: `l-${l.id}`, group: 'My Links', chip: 'items', icon: Link2, title: l.description,
    sub: [l.size, l.unit, l.supplier].filter(Boolean).join(' · '), right: CURRENCY_FORMAT(l.rate),
    text: lc('link', l.description, l.size, l.supplier, ...(l.aliases || [])), nums: nums(l.rate), run: () => { p.onGoPrices(); focusRecord('link', l.id); } }));

  const inv = state.invoice;
  if (inv) {
    E.push({ key: 'inv', group: 'Invoices', chip: 'files', icon: Receipt, title: `Invoice ${inv.invoiceNo || ''}`.trim(), sub: inv.invoiceDate,
      text: lc('invoice tax file', inv.invoiceNo, inv.notes), nums: nums(Number(inv.invoiceNo)), run: () => p.onGoTab('invoice') });
    (inv.lineItems || []).forEach(li => E.push({ key: `inv-${li.id}`, group: 'Invoices', chip: 'files', icon: Receipt, title: li.description || 'Invoice line',
      sub: 'Invoice line', right: CURRENCY_FORMAT(li.amount), text: lc('invoice line', li.description), nums: nums(li.amount, li.percentage), run: () => { p.onGoTab('invoice'); focusRecord('invoice', li.id); } }));
  }
  const rent = state.rentInvoice as any;
  if (rent) E.push({ key: 'rent', group: 'Invoices', chip: 'files', icon: Receipt, title: `Rent Invoice ${rent.invoiceNo || ''}`.trim(),
    text: lc('invoice rent file', rent.invoiceNo, JSON.stringify(rent.lineItems || '')),
    nums: (rent.lineItems || []).flatMap((x: any) => nums(x.amount, x.rate, x.total)), run: () => p.onGoTab('rentInvoice') });

  getNotes().forEach(n => E.push({ key: `n-${n.id}`, group: 'Notes', chip: 'items', icon: StickyNote, title: n.text,
    sub: [n.completed ? 'Fixed' : 'Open', n.context].filter(Boolean).join(' · '), text: lc('note', n.text, n.context), nums: [],
    run: () => p.actions.find(a => a.id === 'notepad')?.run() }));
  HELP_TOPICS.forEach(h => E.push({ key: `h-${h.title}`, group: 'Help topics', chip: 'help', icon: BookOpen, title: h.title,
    text: lc('help guide', h.title, h.keywords), nums: [], run: () => p.onOpenHelp(h.title) }));
  return E;
}

const PER_GROUP = 5;
type Scored = Entry & { score: number };

function filterIndex(index: Entry[], q: string, chip: Chip, dates: Map<string, number>) {
  const hasQ = !!q.trim();
  const out = new Map<string, Scored[]>();
  const now = Date.now();
  for (const e of index) {
    if (chip !== 'all' && chip !== 'amounts' && e.chip !== chip) continue;
    if (!hasQ && chip === 'all' && e.group !== 'Actions' && e.group !== 'Go to') continue;
    let score = 1;
    if (hasQ) {
      score = scoreMatch(q, prepare(e.text, e.nums));
      if (score <= 0) continue;
      // Recent quotes rank a little higher
      const d = dates.get(e.key);
      if (d) score += Math.max(0, 8 - (now - d) / 86400000 / 45);
    }
    if (chip === 'amounts' && !hasAmountHit(q, e.nums)) continue;
    const g = chip === 'amounts' ? `Amounts · ${e.group}` : e.group;
    const arr = out.get(g) || [];
    arr.push({ ...e, score });
    out.set(g, arr);
  }
  return [...out.entries()].map(([g, items]) => [g, hasQ ? items.sort((a, b) => b.score - a.score) : items] as [string, Scored[]]);
}

/* ---- Priority mode: sections the user can rank ---- */
const SECTIONS: { id: string; label: string; groups: string[] }[] = [
  { id: 'boq', label: 'BOQ', groups: ['BOQ items', 'Build versions'] },
  { id: 'prices', label: 'Price database', groups: ['Price database'] },
  { id: 'materials', label: 'Materials', groups: ['Materials'] },
  { id: 'quotes', label: 'Quotes', groups: ['Suppliers & quotes'] },
  { id: 'links', label: 'My Links', groups: ['My Links'] },
  { id: 'drawings', label: 'Drawings', groups: ['Drawings', '3D Draft sketches'] },
  { id: 'invoices', label: 'Invoices', groups: ['Invoices'] },
  { id: 'notes', label: 'Notes', groups: ['Notes'] },
  { id: 'help', label: 'Help', groups: ['Help topics'] },
];
const RANK_COLORS = ['--primary', '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--success', '--warning'];
const sectionOf = (group: string) => SECTIONS.find(x => x.groups.includes(group.replace(/^Amounts · /, '')))?.id;
function fullOrder(picked: string[]) {
  const valid = picked.filter(id => SECTIONS.some(s => s.id === id));
  return [...valid, ...SECTIONS.map(x => x.id).filter(id => !valid.includes(id))];
}

/** Ctrl/Cmd+K global search across every tab, record, amount, help topic and action */
export default function QuickSearch(props: Props) {
  const { open, onOpenChange } = props;
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<Chip>('all');
  const [history, setHistory] = useState<string[]>(() => getSearchHistory());
  const [prefill, setPrefill] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const selectInput = () => requestAnimationFrame(() => { const el = inputRef.current; if (el) { el.focus(); el.select(); } });
  useEffect(() => {
    const reload = () => setHistory(getSearchHistory());
    window.addEventListener(SEARCH_HISTORY_EVENT, reload);
    return () => window.removeEventListener(SEARCH_HISTORY_EVENT, reload);
  }, []);
  useEffect(() => {
    if (!open) return;
    const last = getSearchHistory()[0] ?? '';
    setQ(last); setPrefill(last); setChip('all');
    if (last) { setTimeout(selectInput, 30); }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const showRecent = history.length > 0 && (q.trim() === '' || q === prefill);
  const pickRecent = (t: string) => { setQ(t); setPrefill(t); selectInput(); };
  const index = useMemo(() => (open ? buildIndex(props) : []), [open, props.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<SearchMode>(() => getSearchPriority().mode);
  const [picked, setPicked] = useState<string[]>(() => getSearchPriority().order);
  // Pick up a priority restored from a backup / JSON import
  useEffect(() => {
    const reload = () => { const p = getSearchPriority(); setMode(p.mode); setPicked(p.order); };
    window.addEventListener(SEARCH_PRIORITY_EVENT, reload);
    return () => window.removeEventListener(SEARCH_PRIORITY_EVENT, reload);
  }, []);
  useEffect(() => { saveSearchPriority({ mode, order: picked }); }, [mode, picked]);
  const order = useMemo(() => fullOrder(picked), [picked]);
  const quoteDates = useMemo(() => {
    const m = new Map<string, number>();
    (props.state.supplierQuotes || []).forEach(sq => {
      const t = new Date(sq.date).getTime();
      if (!isFinite(t)) return;
      m.set(`q-${sq.id}`, t);
      sq.items.forEach(it => m.set(`ql-${sq.id}-${it.id}`, t));
    });
    return m;
  }, [props.state.supplierQuotes]);
  const rawGroups = useMemo(() => filterIndex(index, q, chip, quoteDates), [index, q, chip, quoteDates]);
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => { setExpanded([]); }, [q, chip, open]);
  const groups = useMemo(() => {
    if (mode !== 'priority') return rawGroups.map(([g, items]) => ({ g, items, rank: -1 }));
    const rankOf = (g: string) => { const sec = sectionOf(g); return sec ? order.indexOf(sec) : 99; };
    return rawGroups.map(([g, items]) => ({ g, items, rank: rankOf(g) })).sort((a, b) => a.rank - b.rank);
  }, [rawGroups, mode, order]);
  const listRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState('');
  // Always start at the top: select the first result and scroll the list up whenever results change
  useEffect(() => {
    setSelected(!q.trim() && history.length ? 'recent:' + history[0] : groups[0]?.items[0]?.key ?? '');
    requestAnimationFrame(() => { if (listRef.current) listRef.current.scrollTop = 0; });
  }, [groups, open]);
  const colorOf = (rank: number) => (rank >= 0 && rank < RANK_COLORS.length ? `hsl(var(${RANK_COLORS[rank]}))` : undefined);
  /** Move a section to position `pos` (0-based); every other section shifts to fill in. */
  const moveTo = (id: string, pos: number) => setPicked(() => {
    const rest = order.filter(x => x !== id);
    rest.splice(pos, 0, id);
    return rest;
  });

  const run = (fn: () => void) => { addSearchHistory(q); onOpenChange(false); setTimeout(fn, 0); };
  const cycleChip = (d: number) => setChip(c => CHIPS[(CHIPS.findIndex(x => x.id === c) + d + CHIPS.length) % CHIPS.length].id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 max-w-xl top-[8vh] translate-y-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2">
        <Cmd.Command shouldFilter={false} value={selected} onValueChange={setSelected}
          onKeyDown={e => { if (e.key === 'Enter' && !selected.startsWith('recent:')) addSearchHistory(q); if (e.key === 'Tab') { e.preventDefault(); cycleChip(e.shiftKey ? -1 : 1); } }}
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2">
          <Cmd.CommandInput ref={inputRef} value={q} onValueChange={setQ} placeholder="Search anything — items, amounts, files, help, actions…" />
          <div className="flex gap-1 px-3 py-2 border-b border-border overflow-x-auto">
            {CHIPS.map(c => (
              <button key={c.id} onClick={() => setChip(c.id)}
                className={`px-2.5 h-6 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${chip === c.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}>{c.label}</button>
            ))}
            <div className="ml-auto flex shrink-0 rounded-full bg-muted p-0.5" role="group" aria-label="Search mode">
              {(['general', 'priority'] as const).map(m => (
                <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
                  className={`px-2 h-5 rounded-full text-[10px] font-medium capitalize ${mode === m ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>{m}</button>
              ))}
            </div>
          </div>
          {mode === 'priority' && (
            <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border overflow-x-auto bg-muted/30">
              <span className="text-[10px] text-muted-foreground whitespace-nowrap mr-1">Order (tap a number to move):</span>
              {order.map((id, rank) => {
                const sec = SECTIONS.find(s => s.id === id)!;
                return (
                  <DropdownMenu key={id}>
                    <DropdownMenuTrigger asChild>
                      <button title="Change this section's priority"
                        className="inline-flex items-center gap-1 px-2 h-6 rounded-full text-[10px] font-medium whitespace-nowrap border bg-background border-border text-foreground">
                        <span className="w-3.5 h-3.5 rounded-full text-[9px] leading-[14px] text-center text-primary-foreground" style={{ backgroundColor: `hsl(var(${RANK_COLORS[Math.min(rank, RANK_COLORS.length - 1)]}))` }}>{rank + 1}</span>
                        {sec.label}
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-[9rem]">
                      {order.map((_, pos) => (
                        <DropdownMenuItem key={pos} disabled={pos === rank} onSelect={() => moveTo(id, pos)} className="text-xs">
                          Priority {pos + 1}{pos === rank ? ' (current)' : ''}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              })}
              {picked.length > 0 && <button onClick={() => setPicked([])} className="ml-1 text-[10px] text-muted-foreground hover:text-foreground underline whitespace-nowrap">Reset</button>}
            </div>
          )}
          <Cmd.CommandList ref={listRef} className="max-h-[60vh]">
            <Cmd.CommandEmpty>{chip === 'amounts' && !/\d/.test(q) ? 'Type a number, e.g. 1250' : 'Nothing matches that.'}</Cmd.CommandEmpty>
            {showRecent && (
              <Cmd.CommandGroup heading={
                <span className="flex items-center pb-1 border-b border-border text-[11px] font-bold uppercase tracking-wider text-foreground">
                  Recent searches
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => clearSearchHistory()}
                    className="ml-auto text-[10px] font-medium normal-case tracking-normal text-muted-foreground hover:text-destructive">Clear all</button>
                </span>
              }>
                {history.map(t => (
                  <Cmd.CommandItem key={'recent:' + t} value={'recent:' + t} onSelect={() => pickRecent(t)} className="gap-2 group">
                    <Clock className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate text-sm">{t}</span>
                    <button type="button" title="Remove from history"
                      onPointerDown={e => { e.preventDefault(); e.stopPropagation(); }}
                      onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
                      onClick={e => { e.preventDefault(); e.stopPropagation(); removeSearchHistory(t); }}
                      className="p-0.5 rounded text-muted-foreground opacity-60 hover:opacity-100 hover:text-destructive">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Cmd.CommandItem>
                ))}
              </Cmd.CommandGroup>
            )}
            {groups.map(({ g, items, rank }) => (
              <Cmd.CommandGroup key={g} style={rank >= 0 ? { opacity: rank === 0 ? 1 : Math.max(0.4, 0.85 - rank * 0.12) } : undefined}
                heading={rank >= 0 ? (
                  <span className="flex items-center gap-2 pb-1 border-b-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: colorOf(rank), borderColor: colorOf(rank) }}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colorOf(rank) }} />{g}
                    <span className="ml-auto font-medium normal-case tracking-normal text-[10px] opacity-80">{items.length}</span>
                  </span>
                ) : (
                  <span className="flex items-center pb-1 border-b border-border text-[11px] font-bold uppercase tracking-wider text-foreground">{g}</span>
                )}>
                {(expanded.includes(g) ? items : items.slice(0, PER_GROUP)).map(e => (
                  <Cmd.CommandItem key={e.key} value={e.key} onSelect={() => run(e.run)} className="gap-2">
                    <e.icon className="w-4 h-4 shrink-0 text-muted-foreground" style={{ color: colorOf(rank) }} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-sm ${rank === 0 ? 'font-semibold' : 'font-medium'}`} style={{ color: colorOf(rank) }}>{e.title}{e.tag && <span className="ml-1.5 align-middle text-[9px] font-normal tabular-nums text-muted-foreground">#{e.tag}</span>}</div>
                      {e.sub && <div className="truncate text-[11px] text-muted-foreground">{e.sub}</div>}
                    </div>
                    {e.right && <span className="ml-2 shrink-0 text-xs tabular-nums font-medium" style={{ color: colorOf(rank) }}>{e.right}</span>}
                  </Cmd.CommandItem>
                ))}
                {items.length > PER_GROUP && !expanded.includes(g) && (
                  <Cmd.CommandItem value={`more:${g}`} onSelect={() => { setExpanded(x => [...x, g]); setSelected(items[PER_GROUP].key); }}
                    className="gap-2 text-xs text-primary font-medium justify-center">
                    See more ({items.length - PER_GROUP})
                  </Cmd.CommandItem>
                )}
              </Cmd.CommandGroup>
            ))}
          </Cmd.CommandList>
        </Cmd.Command>
      </DialogContent>
    </Dialog>
  );
}
