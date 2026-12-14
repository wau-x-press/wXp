import { withSpinner } from '@/lib/busy';
import { useState, useRef, useCallback, useMemo } from 'react';
import { Plus, Trash2, Search, X, FileDown, Pencil, Check, ChevronDown, ChevronRight, FileUp, Copy, AlertTriangle, Layers, ClipboardPaste, RotateCcw, Archive, Wand2 } from 'lucide-react';
import { openEstimateFor } from '../lib/autoEstimate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AppState, PriceEntry, SupplierQuote, QuoteRawLine, CURRENCY_FORMAT, generateKeywords, parseLengthFromSize, interpolatePrice, normalizeSize, normaliseQuoteUnit, quoteOnlyEntryIds, fillSupplierDetails } from '../types';
import { toast } from 'sonner';

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Props {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
}

export default function PriceDatabase({ state, onChange }: Props) {
  const [view, setView] = useState<'list' | 'add'>('list');
  const [search, setSearch] = useState('');
  const [recycleBinOpen, setRecycleBinOpen] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteQuoteId, setDeleteQuoteId] = useState<string | null>(null);
  const [expandedQuotes, setExpandedQuotes] = useState<string[]>([]);

  const suppliers = [...new Set(state.priceDatabase.map(p => p.supplierName))].sort();
  const totalItems = state.priceDatabase.length;

  const [hideDiscounted, setHideDiscounted] = useState(false);
  const discountedCount = state.priceDatabase.filter(p => p.isDiscounted).length;

  const filtered = state.priceDatabase.filter(p => {
    if (hideDiscounted && p.isDiscounted) return false;
    if (supplierFilter !== 'all' && p.supplierName !== supplierFilter) return false;
    if (search) {
      const s = search.toLowerCase();
      return (p.description || '').toLowerCase().includes(s) || (p.size || '').toLowerCase().includes(s) ||
        (p.supplierName || '').toLowerCase().includes(s) || (p.quoteRef || '').toLowerCase().includes(s);
    }
    return true;
  });

  // Group items by quote — must be called before any early return
  const groupedByQuote = useMemo(() => {
    const groups: { quote: SupplierQuote; items: PriceEntry[] }[] = [];
    const quoteItemIds = new Set<string>();

    for (const q of state.supplierQuotes) {
      const qItemIds = new Set(q.items.map(i => i.id));
      const matchingItems = filtered.filter(p => qItemIds.has(p.id));
      if (matchingItems.length > 0) {
        groups.push({ quote: q, items: matchingItems });
        matchingItems.forEach(i => quoteItemIds.add(i.id));
      }
    }

    const ungrouped = filtered.filter(p => !quoteItemIds.has(p.id));
    return { groups, ungrouped };
  }, [filtered, state.supplierQuotes]);

  // Build cross-reference map: for each entry, which OTHER quotes have the same material
  const crossRefMap = useMemo(() => {
    const map = new Map<string, { supplierName: string; quoteRef: string }[]>();
    // Group entries by normalised description
    const byDesc = new Map<string, PriceEntry[]>();
    for (const p of state.priceDatabase) {
      const key = (p.description || '').toLowerCase().trim();
      if (!byDesc.has(key)) byDesc.set(key, []);
      byDesc.get(key)!.push(p);
    }
    // For each entry, collect other quotes that contain the same description
    for (const p of state.priceDatabase) {
      const key = (p.description || '').toLowerCase().trim();
      const others = (byDesc.get(key) || [])
        .filter(o => o.id !== p.id && (o.supplierName !== p.supplierName || o.quoteRef !== p.quoteRef));
      const uniqueRefs = new Map<string, { supplierName: string; quoteRef: string }>();
      for (const o of others) {
        const rk = `${o.supplierName}|${o.quoteRef}`;
        if (!uniqueRefs.has(rk)) uniqueRefs.set(rk, { supplierName: o.supplierName, quoteRef: o.quoteRef });
      }
      if (uniqueRefs.size > 0) map.set(p.id, Array.from(uniqueRefs.values()));
    }
    return map;
  }, [state.priceDatabase]);

  if (view === 'add') {
    return <AddQuoteView state={state} onChange={onChange} onBack={() => setView('list')} />;
  }

  const toggleQuote = (qId: string) => {
    setExpandedQuotes(prev =>
      prev.includes(qId) ? prev.filter(id => id !== qId) : [...prev, qId]
    );
  };

  const handleDeleteEntry = () => {
    if (!deleteId) return;
    const entry = state.priceDatabase.find(p => p.id === deleteId);
    onChange({
      priceDatabase: state.priceDatabase.filter(p => p.id !== deleteId),
      recycleBin: entry ? [...(state.recycleBin || []), entry] : (state.recycleBin || []),
    });
    setDeleteId(null);
    toast.info('Moved to recycle bin');
  };

  const handleDeleteQuote = () => {
    if (!deleteQuoteId) return;
    const quote = state.supplierQuotes.find(q => q.id === deleteQuoteId);
    if (!quote) return;
    const entryIds = quoteOnlyEntryIds(quote, state.supplierQuotes);
    const removed = state.priceDatabase.filter(p => entryIds.has(p.id));
    onChange({
      priceDatabase: state.priceDatabase.filter(p => !entryIds.has(p.id)),
      supplierQuotes: state.supplierQuotes.filter(q => q.id !== deleteQuoteId),
      recycleBin: [...(state.recycleBin || []), ...removed],
    });
    setDeleteQuoteId(null);
    toast.info(`Moved ${removed.length} items to recycle bin`);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 border-b border-border shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Price Database</h3>
            <p className="text-[10px] text-muted-foreground">
              {totalItems} item{totalItems !== 1 ? 's' : ''} from {suppliers.length} supplier{suppliers.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" className="text-xs h-7 gap-1 relative" onClick={() => setRecycleBinOpen(true)}>
              <Archive className="w-3 h-3" /> Bin
              {(state.recycleBin?.length || 0) > 0 && (
                <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 min-w-[16px] justify-center ml-0.5">
                  {state.recycleBin.length}
                </Badge>
              )}
            </Button>
            <Button size="sm" variant="default" className="text-xs h-7 gap-1" onClick={() => setView('add')}>
              <Plus className="w-3 h-3" /> Add Quote
            </Button>
          </div>
        </div>
        {/* Search + filter */}
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-7">
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search prices..." className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
            {search && <button onClick={() => setSearch('')} aria-label="Clear search" className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
          </div>
          {suppliers.length > 1 && (
            <select aria-label="Filter by supplier" value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)}
              className="bg-muted/50 text-xs rounded-md h-7 px-1.5 text-foreground border-none outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <option value="all">All suppliers</option>
              {suppliers.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {discountedCount > 0 && (
            <Button size="sm" variant={hideDiscounted ? 'default' : 'outline'} className="text-[10px] h-7 px-2 shrink-0"
              onClick={() => setHideDiscounted(v => !v)} title={`${discountedCount} discounted price${discountedCount !== 1 ? 's' : ''}`}>
              {hideDiscounted ? 'Show discounted' : 'Hide discounted'}
            </Button>
          )}
        </div>
      </div>

      {/* Grouped price list */}
      <div className="flex-1 overflow-auto">
        {filtered.length === 0 ? (
          <div className="text-center text-muted-foreground text-xs py-12">
            {totalItems === 0 ? 'No prices yet. Add a supplier quote to get started.' : 'No matching prices.'}
          </div>
        ) : (
          <div>
            {/* Quote groups */}
            {groupedByQuote.groups.map(({ quote, items }) => (
              <div key={quote.id} className="border-b border-border">
                <button
                  onClick={() => toggleQuote(quote.id)}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-muted/20 transition-colors"
                >
                  {expandedQuotes.includes(quote.id)
                    ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                  <div className="flex-1 text-left min-w-0">
                    <div className="text-xs font-medium text-foreground truncate">
                      {quote.supplierName}
                      <span className="text-muted-foreground font-normal"> — {quote.quoteRef || 'No ref'}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {items.length} item{items.length !== 1 ? 's' : ''} · {quote.date}
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteQuoteId(quote.id); }}
                    className="text-destructive/70 hover:text-destructive shrink-0 p-1"
                    title="Delete entire quote"
                    aria-label="Delete entire quote"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </button>
                {expandedQuotes.includes(quote.id) && (
                  <div className="divide-y divide-border/30 bg-muted/5">
                    {items.map(entry => (
                      <PriceRow key={entry.id} entry={entry} onDelete={() => setDeleteId(entry.id)}
                        crossRefs={crossRefMap.get(entry.id)}
                        onEdit={(updates) => {
                          onChange({ priceDatabase: state.priceDatabase.map(p => p.id === entry.id ? { ...p, ...updates, keywords: generateKeywords(updates.description ?? p.description, updates.size ?? p.size, updates.aliases ?? p.aliases) } : p) });
                        }} />
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Ungrouped items */}
            {groupedByQuote.ungrouped.length > 0 && (
              <div className="divide-y divide-border/30">
                {groupedByQuote.groups.length > 0 && (
                  <div className="px-3 py-1.5 bg-muted/10">
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Other Items</span>
                  </div>
                )}
                {groupedByQuote.ungrouped.map(entry => (
                  <PriceRow key={entry.id} entry={entry} onDelete={() => setDeleteId(entry.id)}
                    crossRefs={crossRefMap.get(entry.id)}
                    onEdit={(updates) => {
                      onChange({ priceDatabase: state.priceDatabase.map(p => p.id === entry.id ? { ...p, ...updates, keywords: generateKeywords(updates.description ?? p.description, updates.size ?? p.size, updates.aliases ?? p.aliases) } : p) });
                    }} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete entry dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete Price?</AlertDialogTitle><AlertDialogDescription>Remove this price entry from the database.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDeleteEntry}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete quote dialog */}
      <AlertDialog open={!!deleteQuoteId} onOpenChange={() => setDeleteQuoteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Entire Quote?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the quote and all {state.supplierQuotes.find(q => q.id === deleteQuoteId)?.items.length || 0} items under it from the database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDeleteQuote}>Delete All</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Recycle Bin Drawer */}
      <RecycleBinDrawer
        open={recycleBinOpen}
        onOpenChange={setRecycleBinOpen}
        items={state.recycleBin || []}
        onRestore={(id) => {
          const entry = (state.recycleBin || []).find(p => p.id === id);
          if (!entry) return;
          onChange({
            recycleBin: (state.recycleBin || []).filter(p => p.id !== id),
            priceDatabase: [...state.priceDatabase, entry],
          });
          toast.success('Restored to price database');
        }}
        onDelete={(id) => {
          onChange({ recycleBin: (state.recycleBin || []).filter(p => p.id !== id) });
        }}
        onRestoreAll={() => {
          onChange({
            priceDatabase: [...state.priceDatabase, ...(state.recycleBin || [])],
            recycleBin: [],
          });
          toast.success(`Restored ${(state.recycleBin || []).length} items`);
        }}
        onDeleteAll={() => {
          onChange({ recycleBin: [] });
          toast.info('Recycle bin emptied');
        }}
      />
    </div>
  );
}

/* ---- Price row ---- */
function PriceRow({ entry, onDelete, onEdit, crossRefs }: {
  entry: PriceEntry; onDelete: () => void; onEdit: (u: Partial<PriceEntry>) => void;
  crossRefs?: { supplierName: string; quoteRef: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [desc, setDesc] = useState(entry.description);
  const [size, setSize] = useState(entry.size);
  const [rate, setRate] = useState(entry.rate.toString());
  const [unit, setUnit] = useState(entry.unit);
  const [aliases, setAliases] = useState<string[]>(entry.aliases || []);
  const [newAlias, setNewAlias] = useState('');

  const save = () => {
    onEdit({ description: desc, size, rate: parseFloat(rate) || 0, unit, aliases });
    setEditing(false);
  };

  const addAlias = () => {
    const a = newAlias.trim();
    if (a && !aliases.includes(a)) {
      setAliases([...aliases, a]);
      setNewAlias('');
    }
  };

  const removeAlias = (idx: number) => {
    setAliases(aliases.filter((_, i) => i !== idx));
  };

  if (editing) {
    return (
      <div className="px-3 py-2 bg-muted/20 space-y-1.5">
        <div className="flex gap-1.5">
          <Input value={desc} onChange={e => setDesc(e.target.value)} className="h-7 text-xs flex-1 bg-muted" placeholder="Description" />
          <Input value={size} onChange={e => setSize(e.target.value)} className="h-7 text-xs w-24 bg-muted" placeholder="Size" />
        </div>
        <div className="flex gap-1.5 items-center">
          <Input value={rate} onChange={e => setRate(e.target.value)} type="number" step="0.01" className="h-7 text-xs w-20 bg-muted" placeholder="Rate" />
          <Input value={unit} onChange={e => setUnit(e.target.value)} className="h-7 text-xs w-16 bg-muted" placeholder="Unit" />
          <div className="flex-1" />
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={save}><Check className="w-3 h-3 mr-1" /> Save</Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}><X className="w-3 h-3" /></Button>
        </div>
        {/* Aliases editor */}
        <div className="pt-1">
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide">Quick-tap Aliases</label>
          <p className="text-[9px] text-muted-foreground mb-1">Add alternative names that appear as tap-to-fill chips in the BOQ</p>
          {aliases.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-1">
              {aliases.map((a, i) => (
                <span key={i} className="inline-flex items-center gap-0.5 bg-primary/10 text-primary text-[10px] rounded-md px-1.5 py-0.5">
                  {a}
                  <button onClick={() => removeAlias(i)} aria-label="Remove alias" className="hover:text-destructive ml-0.5"><X className="w-2.5 h-2.5" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-1">
            <Input value={newAlias} onChange={e => setNewAlias(e.target.value)} className="h-6 text-[10px] flex-1 bg-muted"
              placeholder="e.g. Wall Stud, Nogging..."
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addAlias(); } }} />
            <Button aria-label="Add alias" size="sm" variant="secondary" className="h-6 text-[10px] px-2" onClick={addAlias} disabled={!newAlias.trim()}>
              <Plus className="w-2.5 h-2.5" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-1.5 flex items-center gap-2 text-xs hover:bg-muted/20">
      <div className="flex-1 min-w-0">
        <div className="text-foreground truncate flex items-center gap-1">
          {entry.description}
          {entry.isEstimate && (
            <span className="inline-flex items-center gap-0.5 text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5 shrink-0" title={entry.estimatedFrom ? `Estimated between ${entry.estimatedFrom.lowSize} (${CURRENCY_FORMAT(entry.estimatedFrom.lowRate)}) and ${entry.estimatedFrom.highSize} (${CURRENCY_FORMAT(entry.estimatedFrom.highRate)})` : 'Estimated price'}>
              <AlertTriangle className="w-2.5 h-2.5" /> {entry.autoCalc ? 'AUTO-CALCULATED' : 'EST'}
            </span>
          )}
          {entry.isDiscounted && (
            <span className="text-[9px] text-success bg-success/10 rounded px-1 py-0.5 shrink-0" title="From a discounted / special price quote">Discounted</span>
          )}
        </div>
        <div className="text-[10px] text-muted-foreground truncate">{entry.size} · {entry.unit} · <span className="text-primary font-mono">{CURRENCY_FORMAT(entry.rate)}</span></div>
        {entry.aliases && entry.aliases.length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-0.5">
            {entry.aliases.map((a, i) => (
              <span key={i} className="text-[9px] bg-primary/8 text-primary rounded px-1 py-px">{a}</span>
            ))}
          </div>
        )}
        {crossRefs && crossRefs.length > 0 && (
          <div className="flex items-center gap-1 mt-0.5">
            <Layers className="w-2.5 h-2.5 text-primary/70 shrink-0" />
            <span className="text-[9px] text-primary truncate" title={crossRefs.map(r => `${r.supplierName} — ${r.quoteRef}`).join(', ')}>
              Also in {crossRefs.length} other {crossRefs.length === 1 ? 'quote' : 'quotes'}: {crossRefs.map(r => r.supplierName).join(', ')}
            </span>
          </div>
        )}
      </div>
      <div className="text-right shrink-0">
        <div className="text-primary font-mono font-semibold">{CURRENCY_FORMAT(entry.rate)}</div>
        <div className="text-[9px] text-muted-foreground truncate max-w-[100px]">{entry.supplierName}</div>
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        <button onClick={() => openEstimateFor(entry.id)} title="Estimate missing size/supplier" aria-label="Estimate missing size/supplier"
          className="text-muted-foreground hover:text-warning p-1"><Wand2 className="w-3 h-3" /></button>
        <button onClick={() => { setDesc(entry.description); setSize(entry.size); setRate(entry.rate.toString()); setUnit(entry.unit); setAliases(entry.aliases || []); setNewAlias(''); setEditing(true); }}
          className="text-muted-foreground hover:text-foreground p-1"><Pencil className="w-3 h-3" /></button>
        <button onClick={onDelete} aria-label="Delete entry" className="text-destructive/70 hover:text-destructive p-1"><Trash2 className="w-3 h-3" /></button>
      </div>
    </div>
  );
}

/* ---- Recycle Bin Drawer ---- */
function RecycleBinDrawer({ open, onOpenChange, items, onRestore, onDelete, onRestoreAll, onDeleteAll }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  items: PriceEntry[];
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
  onRestoreAll: () => void;
  onDeleteAll: () => void;
}) {
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[340px] sm:w-[400px] p-0 flex flex-col">
        <SheetHeader className="px-4 pt-5 pb-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="text-sm font-semibold flex items-center gap-2">
              <Archive className="w-4 h-4" /> Recycle Bin
              {items.length > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">{items.length}</Badge>
              )}
            </SheetTitle>
          </div>
          {items.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2">
              <Button variant="outline" size="sm" className="text-xs h-7 gap-1 flex-1" onClick={onRestoreAll}>
                <RotateCcw className="w-3 h-3" /> Restore All
              </Button>
              <Button variant="outline" size="sm" className="text-xs h-7 gap-1 flex-1 text-destructive hover:text-destructive" onClick={() => setConfirmDeleteAll(true)}>
                <Trash2 className="w-3 h-3" /> Empty Bin
              </Button>
            </div>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-auto">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Archive className="w-8 h-8 mb-2 opacity-30" />
              <p className="text-sm">Recycle bin is empty</p>
              <p className="text-xs mt-1">Deleted items will appear here for review.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/30">
              {items.map(entry => (
                <div key={entry.id} className="px-3 py-2 flex items-center gap-2 text-xs hover:bg-muted/20">
                  <div className="flex-1 min-w-0">
                    <div className="text-foreground truncate">{entry.description || '(no description)'}</div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {entry.size && <span>{entry.size} · </span>}
                      {entry.unit} · <span className="font-mono">{CURRENCY_FORMAT(entry.rate)}</span>
                      {entry.supplierName && <span> · {entry.supplierName}</span>}
                    </div>
                  </div>
                  <button onClick={() => onRestore(entry.id)} className="text-primary hover:text-primary/80 p-1 shrink-0" title="Restore to database">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => onDelete(entry.id)} className="text-destructive/70 hover:text-destructive p-1 shrink-0" title="Delete permanently">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <AlertDialog open={confirmDeleteAll} onOpenChange={setConfirmDeleteAll}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Empty Recycle Bin?</AlertDialogTitle>
              <AlertDialogDescription>This will permanently delete {items.length} item{items.length !== 1 ? 's' : ''}. This cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => { onDeleteAll(); setConfirmDeleteAll(false); }}>Delete All</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}

/* ---- Add Quote View ---- */
interface QuoteLineItem {
  id: string;
  description: string;
  size: string;
  unit: string;
  rate: string;
  stockCode?: string;
  section?: string;
  lineNo?: string;
  qty?: number;
  amount?: number;
}

const GEMINI_PROMPT = `You are a construction materials quotation parser. I will paste a supplier quotation document.

IMPORTANT: Respond with ONLY a single valid JSON object. No markdown, no explanations, no commentary, no code fences. Just the raw JSON. This is critical — any text outside the JSON will break the import.

Return this EXACT structure:

{"supplier_name":"Company name from the quotation header","item_count":0,"prices_include_gst":false,"salesperson":"Salesperson name","tin_number":"TIN number from the document","quotation_number":"Quotation/invoice number","quote_date":"YYYY-MM-DD","supplier_address":"Physical/postal address","supplier_phone":"Phone number(s)","supplier_email":"Email address","items":[{"line_no":"1","stock_code":"Supplier stock code EXACTLY as printed","description":"Product name EXACTLY as printed","size":"Size spec if separate from description","qty":1,"unit":"Unit EXACTLY as printed e.g. PCE","rate":0.00,"amount":0.00,"section":"Section header this item falls under"}]}

Rules:
- supplier_name: extract from the company/business name on the letterhead or header
- salesperson: extract the salesperson name if shown
- tin_number: extract the TIN number if shown
- quotation_number: extract from any quote number, invoice number, or reference number
- quote_date: YYYY-MM-DD from the document date — use today if not found
- supplier_address: extract the physical or postal address
- supplier_phone: extract phone/fax numbers
- supplier_email: extract the email address
- stock_code: extract the supplier's stock/item code exactly as printed (e.g. "1-00-0001", "5-00-0002")
- description: COPY THE EXACT PRODUCT DESCRIPTION as printed on the quotation. Do NOT rename, shorten, or rephrase. Include the full text including any asterisks, model numbers, etc. For example "DAR 75 X 50 / 3.0 Mtr*" not "Dressed Timber"
- size: if size info is embedded in the description, extract it into "size" AS WELL but still keep the full description unchanged
- section: the section header this item falls under (e.g. "FOUNDATION WORKS", "WALLING WORKS", "ROOFING WORKS", "DOORS&WINDOWS WORKS", "PAINT& FINISHING WORKS"). Items listed after a section header like "7-99-9999 FOUNDATION WORKS" belong to that section until the next section header appears
- Include ALL priced line items — do not skip any products
- Skip section header rows themselves (items with rate 0.01 and description like "FOUNDATION WORKS") — they are headers not products
- "rate" must be the UNIT PRICE as a plain number (no currency symbols, no commas)
- If a line shows quantity pricing, calculate and use the price per single unit
- Ignore subtotals, totals, tax lines, delivery/freight charges — only individual product items
- Units: copy the unit EXACTLY as printed (e.g. PCE, EA, MTR, BG, PR, ROL) — do NOT convert, rename or change case
- Every rate must be a positive number — skip items with no price or rate of 0.01

Works for ANY supplier, including scanned/photocopied hard-copy quotes. Imported values must match the printed quote one-to-one so they can be referenced back to the paper:
- supplier_name is the company on the letterhead/header (e.g. "EXAMPLE BUILDING SUPPLY LTD") — NEVER the customer (e.g. "CASH AND CARRY"). Ignore customer blocks, "Deliver To", bank details, remarks, "Powered by airPOS" and other page footers, and "Printed:" lines
- Process EVERY page. Column header rows that repeat at the top of each page are not products — skip them
- rate is the UNIT selling price column (e.g. "Selling Price", "Unit Price") — NOT the Gross Amount, Net Amount or line total
- qty: the printed quantity as a plain number. amount: the printed line amount (gross/line total) as a plain number
- line_no: the printed row number as text; if rows are not numbered, use the row order (1, 2, 3…)
- Scanned quotes may have smudged digits: check that rate x qty equals the line amount on each row. If they disagree, correct the misread digits using qty and the line amount
- If a description is clearly cut off at the column edge (e.g. "THREADED ROD HDG 16mm X 1.2M(ACC"), you may complete it ONLY when the completion is obvious. Never change, reorder or remove any of the printed text
- stock_code: copy EXACTLY as printed, including any bracketed text, e.g. "100001 (AB0001"
- Return EVERY printed product row, including rows that repeat the same item — do NOT remove duplicates
- If the quote has no section headers, set section to ""
- prices_include_gst: false if GST/Tax is added on top at the bottom (e.g. Gross Total + Tax = Nett Total), true if prices already include GST
- item_count: the number of printed product rows (must equal the number of items in your "items" array)
- Inch and feet marks stay exactly as printed. Inside JSON strings write an inch mark as an escaped \\" (e.g. CEILING FAN 36" is written "CEILING FAN 36\\""). Feet marks stay as '
- CRITICAL: every double-quote character inside a string value MUST be escaped as \\" — never leave an unescaped " inside a value
- Your ENTIRE response must be ONLY the JSON object — nothing before it, nothing after it
- Do NOT wrap it in \`\`\`json or any code block
- Do NOT add any summary, explanation, or notes
- The response should start with { and end with }`;

function AddQuoteView({ state, onChange, onBack }: { state: AppState; onChange: (p: Partial<AppState>) => void; onBack: () => void }) {
  const [supplierName, setSupplierName] = useState('');
  const [quoteRef, setQuoteRef] = useState('');
  const [quoteDate, setQuoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [discounted, setDiscounted] = useState(false);
  const [lines, setLines] = useState<QuoteLineItem[]>([
    { id: '1', description: '', size: '', unit: 'ea', rate: '' },
  ]);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showFallback, setShowFallback] = useState(false);
  const [geminiMeta, setGeminiMeta] = useState<{
    salesperson?: string; tinNumber?: string; quotationNumber?: string;
    supplierAddress?: string; supplierPhone?: string; supplierEmail?: string;
  }>({});

  /* ---- Parse JSON from Gemini ---- */
  interface GeminiResult {
    items: QuoteLineItem[];
    supplierName?: string;
    quoteRef?: string;
    quoteDate?: string;
    salesperson?: string;
    tinNumber?: string;
    quotationNumber?: string;
    supplierAddress?: string;
    supplierPhone?: string;
    supplierEmail?: string;
  }

  const parseGeminiJson = (raw: string): GeminiResult | null => {
    /** Sanitise a string so JSON.parse can handle Gemini's copy-paste quirks */
    const sanitise = (s: string): string => {
      let t = s;
      // 1. Strip invisible Unicode: BOM, zero-width spaces, soft hyphens, etc.
      t = t.replace(/[\uFEFF\u200B\u200C\u200D\u200E\u200F\u2028\u2029\u00AD\u034F\u061C\u180E]/g, '');
      // 2. Replace non-breaking spaces with regular spaces
      t = t.replace(/\u00A0/g, ' ');
      // 3. Replace smart/curly double quotes with straight double quotes
      t = t.replace(/[\u201C\u201D\u201E\u201F\u2033\u2036\u275D\u275E\uFF02]/g, '"');
      // 4. Replace smart/curly single quotes with straight single quotes
      t = t.replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u275B\u275C\uFF07]/g, "'");
      // 5. Remove trailing commas before ] or }
      t = t.replace(/,(\s*[}\]])/g, '$1');
      return t;
    };

    const tryParse = (s: string) => {
      const clean = sanitise(s);
      try { return JSON.parse(clean); } catch { /* fall through to repair */ }
      try { return JSON.parse(repairJson(clean)); } catch { return null; }
    };

    /**
     * Repair JSON with unescaped double-quotes inside string values.
     * Walks char-by-char: when inside a string, if we hit a `"` whose next
     * non-whitespace char does NOT look structural (`:`, `,`, `}`, `]`, end)
     * we treat it as an embedded quote and strip it.
     */
    const repairJson = (s: string): string => {
      const out: string[] = [];
      let inString = false;
      let i = 0;
      while (i < s.length) {
        const ch = s[i];
        if (ch === '\\' && inString) {
          // escaped char — keep both
          out.push(ch, s[i + 1] || '');
          i += 2;
          continue;
        }
        if (ch === '"') {
          if (!inString) {
            // opening a string
            inString = true;
            out.push(ch);
            i++;
            continue;
          }
          // We're inside a string and hit a `"`. Is it the real closing quote?
          // Look at the next non-whitespace character after this quote.
          let j = i + 1;
          while (j < s.length && (s[j] === ' ' || s[j] === '\t' || s[j] === '\n' || s[j] === '\r')) j++;
          const next = s[j] || '';
          if (next === ':' || next === ',' || next === '}' || next === ']' || j >= s.length) {
            // Looks structural — this is the real closing quote
            inString = false;
            out.push(ch);
          } else {
            // Embedded quote inside a value — skip it
          }
          i++;
          continue;
        }
        out.push(ch);
        i++;
      }
      return out.join('');
    };

    const extract = (text: string): any => {
      // Pre-sanitise the whole input once for regex matching
      const clean = sanitise(text);

      // 1. Try code fences — relaxed: optional language tag, flexible whitespace
      const fenceMatch = clean.match(/```\s*(?:json|JSON)?\s*\n?([\s\S]*?)\n?\s*```/);
      if (fenceMatch) {
        const result = tryParse(fenceMatch[1].trim());
        if (result) return result;
      }

      // 2. Find first { and last } and try parsing that
      const first = clean.indexOf('{');
      const last = clean.lastIndexOf('}');
      if (first !== -1 && last > first) {
        const result = tryParse(clean.slice(first, last + 1));
        if (result) return result;
      }

      // 3. Try line-by-line to find where valid JSON starts
      const lines = clean.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim().startsWith('{') || lines[i].trim().startsWith('[')) {
          const candidate = lines.slice(i).join('\n');
          const endBrace = candidate.lastIndexOf('}');
          const endBracket = candidate.lastIndexOf(']');
          const end = Math.max(endBrace, endBracket);
          if (end > 0) {
            const result = tryParse(candidate.slice(0, end + 1));
            if (result) return result;
          }
        }
      }

      return null;
    };

    try {
      const parsed = extract(raw);
      if (!parsed) return null;
      const items = parsed.items || parsed;
      if (!Array.isArray(items) || items.length === 0) return null;
      const lineItems = items
        .filter((it: any) => it.description)
        .map((it: any, i: number) => {
          return {
            id: `gem_${Date.now()}_${i}`,
            description: String(it.description || '').trim(),
            size: String(it.size || '').trim(),
            unit: String(it.unit || 'ea').trim(),
            rate: String(Math.max(0, parseFloat(it.rate) || 0)),
            stockCode: it.stock_code ? String(it.stock_code).trim() : undefined,
            section: it.section ? String(it.section).trim() : undefined,
            lineNo: it.line_no != null && String(it.line_no).trim() ? String(it.line_no).trim() : String(i + 1),
            qty: it.qty != null && !isNaN(parseFloat(it.qty)) ? parseFloat(it.qty) : undefined,
            amount: it.amount != null && !isNaN(parseFloat(String(it.amount).replace(/,/g, ''))) ? parseFloat(String(it.amount).replace(/,/g, '')) : undefined,
          };
        });
      return {
        items: lineItems,
        supplierName: parsed.supplier_name ? String(parsed.supplier_name).trim() : undefined,
        quoteRef: parsed.quote_reference || parsed.quotation_number ? String(parsed.quote_reference || parsed.quotation_number).trim() : undefined,
        quoteDate: parsed.quote_date ? String(parsed.quote_date).trim() : undefined,
        salesperson: parsed.salesperson ? String(parsed.salesperson).trim() : undefined,
        tinNumber: parsed.tin_number ? String(parsed.tin_number).trim() : undefined,
        quotationNumber: parsed.quotation_number ? String(parsed.quotation_number).trim() : undefined,
        supplierAddress: parsed.supplier_address ? String(parsed.supplier_address).trim() : undefined,
        supplierPhone: parsed.supplier_phone ? String(parsed.supplier_phone).trim() : undefined,
        supplierEmail: parsed.supplier_email ? String(parsed.supplier_email).trim() : undefined,
      };
    } catch (err) {
      console.error('[parseGeminiJson] Failed to parse:', err, '\nRaw input (first 500 chars):', raw.slice(0, 500));
      return null;
    }
  };

  const applyGeminiResult = useCallback((result: GeminiResult, source: string) => {
    setLines(result.items);
    if (result.supplierName && !supplierName) setSupplierName(result.supplierName);
    if (result.quoteRef && !quoteRef) setQuoteRef(result.quoteRef);
    if (result.quotationNumber && !quoteRef) setQuoteRef(result.quotationNumber);
    if (result.quoteDate && /^\d{4}-\d{2}-\d{2}$/.test(result.quoteDate)) setQuoteDate(result.quoteDate);
    setGeminiMeta({
      salesperson: result.salesperson,
      tinNumber: result.tinNumber,
      quotationNumber: result.quotationNumber,
      supplierAddress: result.supplierAddress,
      supplierPhone: result.supplierPhone,
      supplierEmail: result.supplierEmail,
    });
    toast.success(`Imported ${result.items.length} items from ${source}`);
  }, [supplierName, quoteRef]);

  const importFromFile = useCallback((file: File) => {
    const reader = new FileReader();
    void withSpinner('Importing the price file…', () => new Promise<void>(done => {
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        const result = parseGeminiJson(text);
        if (!result || result.items.length === 0) {
          toast.error('Could not parse file — check the JSON format');
          return;
        }
        applyGeminiResult(result, file.name);
      };
      reader.onloadend = () => done();
      reader.readAsText(file);
    }));
  }, [applyGeminiResult]);

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    importFromFile(file);
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) importFromFile(file);
  }, [importFromFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragging(false), []);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GEMINI_PROMPT);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = GEMINI_PROMPT;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setPromptCopied(true);
    toast.success('Prompt copied! Paste it into Gemini with your quote.');
    setTimeout(() => setPromptCopied(false), 3000);
  };

  const addRow = () => {
    setLines([...lines, { id: `${Date.now()}`, description: '', size: '', unit: 'ea', rate: '' }]);
  };

  const updateLine = (id: string, updates: Partial<QuoteLineItem>) => {
    setLines(lines.map(l => l.id === id ? { ...l, ...updates } : l));
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    setLines(lines.filter(l => l.id !== id));
  };

  const handlePaste = (id: string, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\t') && !text.includes('\n')) return;
    e.preventDefault();

    // Detect JSON and route through parseGeminiJson
    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.includes('"items"')) {
      const result = parseGeminiJson(text);
      if (result && result.items.length > 0) {
        applyGeminiResult(result, 'pasted JSON');
        return;
      }
    }

    const pasteLines = text.split('\n').filter(l => l.trim());
    const newLines: QuoteLineItem[] = [];

    for (const line of pasteLines) {
      const parts = line.split('\t');
      if (parts.length >= 2) {
        newLines.push({
          id: `paste_${Date.now()}_${Math.random()}`,
          description: parts[0]?.trim() || '',
          size: parts[1]?.trim() || '',
          unit: parts[2]?.trim() || 'ea',
          rate: parts[3]?.trim() || '',
        });
      } else {
        newLines.push({
          id: `paste_${Date.now()}_${Math.random()}`,
          description: parts[0]?.trim() || '',
          size: '', unit: 'ea', rate: '',
        });
      }
    }

    if (newLines.length > 0) {
      const currentIdx = lines.findIndex(l => l.id === id);
      const before = lines.slice(0, currentIdx);
      const after = lines.slice(currentIdx + 1);
      setLines([...before, ...newLines, ...after]);
    }
  };

  const saveQuote = () => {
    if (!supplierName.trim()) return;
    const validLines = lines.filter(l => l.description.trim());
    if (validLines.length === 0) return;

    // Generate a unique quote ID with round number to avoid naming conflicts
    const existingRefs = state.supplierQuotes
      .filter(q => q.supplierName.toLowerCase() === supplierName.trim().toLowerCase())
      .length;
    const round = existingRefs + 1;
    const quoteId = `quote_${Date.now()}_r${round}`;
    const refLabel = quoteRef.trim() ? `${quoteRef.trim()} (R${round})` : `Round ${round}`;

    // Build dedup key for matching against existing entries
    const mkKey = (desc: string, size: string, unit: string, supplier: string) =>
      `${desc.toLowerCase().trim()}|${normalizeSize(size)}|${normaliseQuoteUnit(unit)}|${supplier.toLowerCase().trim()}`;

    // Index existing entries for fast lookup
    const existingByKey = new Map<string, PriceEntry>();
    for (const p of state.priceDatabase) {
      // Auto-calculated estimates are never overwritten by imports — the real line is added
      // separately and the Estimated tab offers Accept/Dismiss.
      if (p.autoCalc) continue;
      existingByKey.set(mkKey(p.description, p.size, p.unit, p.supplierName), p);
    }

    const newEntries: PriceEntry[] = [];
    const updatedDb = [...state.priceDatabase];
    const quoteItems: PriceEntry[] = [];
    const rawLines: QuoteRawLine[] = [];
    const pushRaw = (l: QuoteLineItem, idx: number, entryId: string) => rawLines.push({
      lineNo: l.lineNo || String(idx + 1),
      stockCode: l.stockCode,
      description: l.description.trim(),
      size: l.size.trim(),
      qty: l.qty,
      unit: l.unit.trim() || 'ea',
      rate: parseFloat(l.rate) || 0,
      amount: l.amount,
      priceEntryId: entryId,
    });

    for (const [lineIdx, l] of validLines.entries()) {
      const desc = l.description.trim();
      const size = l.size.trim();
      const unit = l.unit.trim() || 'ea';
      const rate = parseFloat(l.rate) || 0;
      const key = mkKey(desc, size, unit, supplierName.trim());
      const existing = existingByKey.get(key);

      if (existing) {
        pushRaw(l, lineIdx, existing.id);
        const seenIdx = quoteItems.findIndex(p => p.id === existing.id);
        if (seenIdx >= 0) {
          // Item already appeared earlier in this same quote → keep the lower rate, list it once
          const cur = quoteItems[seenIdx];
          if (rate > 0 && rate < cur.rate) {
            const lowered = { ...cur, rate };
            quoteItems[seenIdx] = lowered;
            const di = updatedDb.findIndex(p => p.id === cur.id);
            if (di >= 0) updatedDb[di] = lowered;
            const ni = newEntries.findIndex(p => p.id === cur.id);
            if (ni >= 0) newEntries[ni] = lowered;
          }
          continue;
        }
        if (existing.rate === rate) {
          // Same item, same price → skip, reference existing entry in the quote
          quoteItems.push(existing);
        } else {
          // Same item, different price → update the existing entry
          const idx = updatedDb.findIndex(p => p.id === existing.id);
          const newIdx = idx < 0 ? newEntries.findIndex(p => p.id === existing.id) : -1;
          if (newIdx >= 0) {
            // Duplicate line within this same quote → keep the lower rate, don't drop it
            if (rate > 0 && rate < newEntries[newIdx].rate) {
              newEntries[newIdx] = { ...newEntries[newIdx], rate };
              existingByKey.set(key, newEntries[newIdx]);
              const qi = quoteItems.findIndex(p => p.id === existing.id);
              if (qi >= 0) quoteItems[qi] = newEntries[newIdx];
            }
          } else if (idx >= 0) {
            updatedDb[idx] = {
              ...updatedDb[idx],
              rate,
              quoteRef: refLabel,
              quoteDate,
              keywords: generateKeywords(desc, size, updatedDb[idx].aliases),
              stockCode: l.stockCode || updatedDb[idx].stockCode,
              section: l.section || updatedDb[idx].section,
              isDiscounted: discounted || undefined,
            };
            quoteItems.push(updatedDb[idx]);
          }
        }
      } else {
        // New entry
        const entry: PriceEntry = {
          id: `pe_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          description: desc,
          size,
          unit,
          rate,
          supplierName: supplierName.trim(),
          quoteRef: refLabel,
          quoteDate,
          keywords: generateKeywords(desc, size),
          aliases: [],
          stockCode: l.stockCode,
          section: l.section,
          ...(discounted ? { isDiscounted: true } : {}),
        };
        newEntries.push(entry);
        quoteItems.push(entry);
        pushRaw(l, lineIdx, entry.id);
        // Add to lookup so later lines in the same import don't duplicate each other
        existingByKey.set(key, entry);
      }
    }

    const combinedDb = [...updatedDb, ...newEntries];

    // Generate interpolated estimates for missing sizes, then dedup those too
    const estimatedRaw = generateEstimates(newEntries, combinedDb);
    const dedupedEstimates: PriceEntry[] = [];
    for (const est of estimatedRaw) {
      const key = mkKey(est.description, est.size, est.unit, est.supplierName);
      if (!existingByKey.has(key)) {
        dedupedEstimates.push(est);
        existingByKey.set(key, est);
      }
    }

    // Build section headers from items
    const sectionHeaders: { name: string; startIndex: number; endIndex: number }[] = [];
    let currentSection = '';
    let sectionStart = 0;
    for (let i = 0; i < quoteItems.length; i++) {
      const itemSection = quoteItems[i]?.section || '';
      if (itemSection && itemSection !== currentSection) {
        if (currentSection) sectionHeaders.push({ name: currentSection, startIndex: sectionStart, endIndex: i - 1 });
        currentSection = itemSection;
        sectionStart = i;
      }
    }
    if (currentSection) sectionHeaders.push({ name: currentSection, startIndex: sectionStart, endIndex: quoteItems.length - 1 });

    const quote: SupplierQuote = {
      id: quoteId,
      supplierName: supplierName.trim(),
      quoteRef: refLabel,
      date: quoteDate,
      items: quoteItems,
      quotationNumber: geminiMeta.quotationNumber || quoteRef.trim() || undefined,
      salesperson: geminiMeta.salesperson,
      tinNumber: geminiMeta.tinNumber,
      supplierAddress: geminiMeta.supplierAddress,
      supplierPhone: geminiMeta.supplierPhone,
      supplierEmail: geminiMeta.supplierEmail,
      sectionHeaders: sectionHeaders.length > 0 ? sectionHeaders : undefined,
      rawLines,
    };

    onChange({
      priceDatabase: [...combinedDb, ...dedupedEstimates],
      supplierQuotes: [...state.supplierQuotes, fillSupplierDetails(quote, state.supplierQuotes)],
    });
    onBack();
  };

  const validCount = lines.filter(l => l.description.trim()).length;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-border shrink-0">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-foreground">Add Supplier Quote</h3>
          <Button size="sm" variant="ghost" className="text-xs h-7" onClick={onBack}><X className="w-3 h-3 mr-1" /> Cancel</Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-3 py-2 space-y-3">
        {/* Quote header fields */}
        <div className="space-y-1.5">
          <div>
            <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Supplier Name *</label>
            <Input value={supplierName} onChange={e => setSupplierName(e.target.value)} className="h-8 text-xs bg-muted mt-0.5" placeholder="e.g. SVS Hardware" />
          </div>
          <div className="flex gap-1.5">
            <div className="flex-1">
              <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Quote Ref</label>
              <Input value={quoteRef} onChange={e => setQuoteRef(e.target.value)} className="h-8 text-xs bg-muted mt-0.5" placeholder="e.g. QT-2024-0891" />
            </div>
            <div className="w-28">
              <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Date</label>
              <Input type="date" value={quoteDate} onChange={e => setQuoteDate(e.target.value)} className="h-8 text-xs bg-muted mt-0.5" />
            </div>
          </div>
          <label className="flex items-start gap-2 rounded-md border border-border px-2.5 py-2 cursor-pointer hover:bg-muted/30">
            <input type="checkbox" checked={discounted} onChange={e => setDiscounted(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              <span className="block text-xs font-medium text-foreground">Discounted / special price</span>
              <span className="block text-[10px] text-muted-foreground">Marks every price from this quote with a "Discounted" badge.</span>
            </span>
          </label>
        </div>

        {/* ═══ Step 1: Copy Prompt for Gemini ═══ */}
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="px-3 py-2 bg-muted/30">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold text-primary bg-primary/10 rounded px-1.5 py-0.5">STEP 1</span>
              <span className="text-xs font-semibold text-foreground">Copy prompt for Gemini</span>
            </div>
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              Copy → open <a href="https://gemini.google.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">gemini.google.com</a> → paste prompt → attach PDF → send. Then copy Gemini{"'"}s JSON response and paste it directly below.
            </p>
          </div>
          <div className="px-3 py-2">
            <Button size="sm" onClick={handleCopyPrompt}
              className={`text-xs h-8 gap-1.5 w-full ${promptCopied ? 'bg-success hover:bg-success/90' : ''}`}>
              {promptCopied ? <><Check className="w-3.5 h-3.5" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Gemini Prompt</>}
            </Button>
          </div>
        </div>

        {/* ═══ Step 2: Import ═══ */}
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="px-3 py-2 bg-muted/30">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold text-primary bg-primary/10 rounded px-1.5 py-0.5">STEP 2</span>
              <span className="text-xs font-semibold text-foreground">Import Gemini result</span>
            </div>
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              Copy Gemini{"'"}s reply, come back here, tap the button below. That{"'"}s it.
            </p>
          </div>
          <div className="px-3 py-2 space-y-2">
            {/* PRIMARY: One-tap clipboard read + parse */}
            <Button size="sm" variant="default" className="text-xs h-10 gap-2 w-full font-semibold"
              onClick={async () => {
                let raw = '';
                try {
                  raw = await navigator.clipboard.readText();
                } catch {
                  toast.error('Clipboard access blocked — use the text box below instead.');
                  setShowFallback(true);
                  return;
                }
                if (!raw.trim()) {
                  toast.error('Clipboard is empty — copy Gemini\'s reply first.');
                  return;
                }
                const result = parseGeminiJson(raw);
                if (!result || result.items.length === 0) {
                  toast.error('Couldn\'t parse. Received: ' + raw.slice(0, 150).replace(/\n/g, ' ') + (raw.length > 150 ? '...' : ''));
                  setShowFallback(true);
                  setPasteText(raw);
                  return;
                }
                applyGeminiResult(result, 'clipboard');
              }}>
              <ClipboardPaste className="w-4 h-4" /> Paste & Parse from Clipboard
            </Button>

            {/* Fallback: manual textarea — hidden by default */}
            {!showFallback && (
              <button onClick={() => setShowFallback(true)}
                className="w-full text-[10px] text-muted-foreground hover:text-foreground py-1 transition-colors">
                Clipboard not working? Tap here to paste manually
              </button>
            )}
            {showFallback && (
              <div className="space-y-2 pt-1">
                <textarea
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                  rows={4}
                  placeholder={'Paste Gemini\'s JSON response here...'}
                  className="w-full bg-muted/50 text-xs rounded-lg border border-border/60 px-2.5 py-2 outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground font-mono resize-none"
                />
                <Button size="sm" variant="secondary" className="text-xs h-8 gap-1.5 w-full"
                  disabled={!pasteText.trim()}
                  onClick={() => {
                    const result = parseGeminiJson(pasteText);
                    if (!result || result.items.length === 0) {
                      toast.error('Couldn\'t parse. Received: ' + pasteText.slice(0, 150).replace(/\n/g, ' ') + (pasteText.length > 150 ? '...' : ''));
                      return;
                    }
                    applyGeminiResult(result, 'pasted text');
                    setPasteText('');
                  }}>
                  <Check className="w-3.5 h-3.5" /> Parse Pasted Text
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2 py-1">
              <div className="flex-1 border-t border-border/40" />
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">or import file</span>
              <div className="flex-1 border-t border-border/40" />
            </div>

            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => jsonInputRef.current?.click()}
              role="button"
              tabIndex={0}
              aria-label="Choose a .json file to import"
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jsonInputRef.current?.click(); } }}
              className={`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${dragging ? 'border-primary bg-primary/10' : 'border-border/60 hover:border-primary/40 hover:bg-primary/5'}`}
            >
              <FileUp className={`w-8 h-8 ${dragging ? 'text-primary' : 'text-muted-foreground'}`} />
              <div className="text-center">
                <p className={`text-xs font-medium ${dragging ? 'text-primary' : 'text-muted-foreground'}`}>
                  {dragging ? 'Drop file here' : 'Drag & drop .json file here'}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">or tap to browse</p>
              </div>
            </div>
            <input ref={jsonInputRef} type="file" accept=".json,.txt" onChange={handleImportJsonFile} className="hidden" />
            <Button size="sm" variant="secondary" className="text-xs h-8 gap-1.5 w-full"
              onClick={() => jsonInputRef.current?.click()}>
              <FileUp className="w-3.5 h-3.5" /> Import .json File
            </Button>
          </div>
        </div>

        {/* Line items */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Items (paste, import, or type manually)</label>
            <span className="text-[10px] text-muted-foreground">{validCount} valid</span>
          </div>
          <div className="space-y-1">
            {lines.map((line, i) => (
              <div key={line.id} className="flex items-center gap-1">
                <span className="text-[10px] text-muted-foreground w-4 text-right shrink-0">{i + 1}</span>
                <Input value={line.description} onChange={e => updateLine(line.id, { description: e.target.value })}
                  onPaste={e => handlePaste(line.id, e)}
                  className="h-7 text-xs flex-1 bg-muted" placeholder="Description" />
                <Input value={line.size} onChange={e => updateLine(line.id, { size: e.target.value })}
                  className="h-7 text-xs w-20 bg-muted" placeholder="Size" />
                <Input value={line.unit} onChange={e => updateLine(line.id, { unit: e.target.value })}
                  className="h-7 text-xs w-12 bg-muted" placeholder="Unit" />
                <Input value={line.rate} onChange={e => updateLine(line.id, { rate: e.target.value })}
                  type="number" step="0.01" className="h-7 text-xs w-16 bg-muted font-mono" placeholder="Rate" />
                <button onClick={() => removeLine(line.id)} className="text-destructive/70 hover:text-destructive shrink-0"
                  disabled={lines.length <= 1}>
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="ghost" className="text-xs h-7 mt-1 gap-1" onClick={addRow}>
            <Plus className="w-3 h-3" /> Add Row
          </Button>
        </div>
      </div>

      {/* Save footer */}
      <div className="px-3 py-2 border-t border-border shrink-0 flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">{validCount} item{validCount !== 1 ? 's' : ''} ready to save</span>
        <Button size="sm" className="text-xs h-8 gap-1" onClick={saveQuote} disabled={!supplierName.trim() || validCount === 0}>
          <FileDown className="w-3 h-3" /> Save Quote
        </Button>
      </div>
    </div>
  );
}

/**
 * Generate interpolated estimates for sizes that exist in the new entries but
 * are missing from the combined database. Groups items by description+unit and
 * uses linear interpolation between known length-based prices.
 */
function generateEstimates(newEntries: PriceEntry[], existingDb: PriceEntry[]): PriceEntry[] {
  const allEntries = [...existingDb, ...newEntries];
  const estimates: PriceEntry[] = [];

  // Group all entries by normalised description + unit
  const groups = new Map<string, { length: number; rate: number; size: string; entry: PriceEntry }[]>();

  for (const entry of allEntries) {
    const len = parseLengthFromSize(entry.size);
    if (len === null) continue;
    const key = `${entry.description.toLowerCase().trim()}|${entry.unit.toLowerCase().trim()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ length: len, rate: entry.rate, size: entry.size, entry });
  }

  // For each group with 2+ known lengths, check common intermediate lengths
  const commonLengths = [2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.2, 4.5, 4.8, 5.1, 5.4, 5.7, 6.0, 6.3, 6.6, 6.9, 7.2];

  for (const [, dataPoints] of groups.entries()) {
    if (dataPoints.length < 2) continue;

    const knownLengths = new Set(dataPoints.map(d => Math.round(d.length * 100) / 100));
    const sortedPoints = [...dataPoints].sort((a, b) => a.length - b.length);
    const minLen = sortedPoints[0].length;
    const maxLen = sortedPoints[sortedPoints.length - 1].length;

    for (const targetLen of commonLengths) {
      if (targetLen <= minLen || targetLen >= maxLen) continue;
      if (knownLengths.has(targetLen)) continue;

      const result = interpolatePrice(targetLen, dataPoints);
      if (!result) continue;

      const refEntry = dataPoints[0].entry;

      estimates.push({
        id: `est_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        description: refEntry.description,
        size: `${targetLen}m`,
        unit: refEntry.unit,
        rate: result.rate,
        supplierName: refEntry.supplierName,
        quoteRef: refEntry.quoteRef,
        quoteDate: refEntry.quoteDate,
        keywords: generateKeywords(refEntry.description, `${targetLen}m`),
        aliases: [],
        isEstimate: true,
        estimatedFrom: {
          lowSize: result.lowSize,
          lowRate: result.lowRate,
          highSize: result.highSize,
          highRate: result.highRate,
        },
      });
    }
  }

  return estimates;
}
