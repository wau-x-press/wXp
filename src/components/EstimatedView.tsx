import { useMemo, useState } from 'react';
import { Wand2, Plus, RefreshCw, Check, X, Clock, Sparkles, Trash2, PackagePlus, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AppState, PriceEntry, CURRENCY_FORMAT } from '../types';
import { findQuoteMatch, isStale, openEstimateFor } from '../lib/autoEstimate';
import { toast } from 'sonner';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  onRecalculate: (entry: PriceEntry) => void;
}

const METHOD_LABEL = { 'size-scale': 'Scaled by size', 'supplier-ratio': 'Supplier ratio', manual: 'Manual', 'smart-scale': 'Smart scale' } as const;

export default function EstimatedView({ state, onChange, onRecalculate }: Props) {
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [compare, setCompare] = useState<{ est: PriceEntry; real: PriceEntry } | null>(null);
  const ownMaterial = (id: string) => (state.materials || []).find(m => m.isEstimate && m.priceEntryIds.includes(id));
  const estimates = useMemo(() => state.priceDatabase.filter(p => p.autoCalc), [state.priceDatabase]);
  const matches = useMemo(() => new Map(estimates.map(e => [e.id, findQuoteMatch(e, state.priceDatabase)])), [estimates, state.priceDatabase]);

  const update = (id: string, fn: (p: PriceEntry) => PriceEntry) =>
    onChange({ priceDatabase: state.priceDatabase.map(p => p.id === id ? fn(p) : p) });

  const accept = (est: PriceEntry, real: PriceEntry) => {
    const own = ownMaterial(est.id);
    onChange({
      priceDatabase: state.priceDatabase.map(p => p.id === est.id ? {
      ...p, description: real.description, size: real.size, rate: real.rate, unit: real.unit, quoteRef: real.quoteRef, quoteDate: real.quoteDate,
      isEstimate: false, autoCalc: undefined,
      priceHistory: [...(p.priceHistory || []), { rate: p.rate, date: p.quoteDate, supplierName: `${p.supplierName} (estimate)` }],
      } : p),
      ...(own ? { materials: (state.materials || []).map(m => m.id === own.id ? { ...m, isEstimate: false, defaultRate: real.rate, defaultSize: real.size } : m) } : {}),
    });
    setCompare(null);
    toast.success('Replaced with the real quote');
  };
  const dismiss = (est: PriceEntry, real: PriceEntry) => {
    setCompare(null);
    update(est.id, p => ({ ...p, autoCalc: p.autoCalc && { ...p.autoCalc, dismissedIds: [...(p.autoCalc.dismissedIds || []), real.id] } }));
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between shrink-0">
        <div>
          <h3 className="text-xs font-semibold">Estimated materials</h3>
          <p className="text-[10px] text-muted-foreground">Auto-calculated sizes & prices you've asked for. They flash when a real quote matches.</p>
        </div>
        <Button size="sm" className="h-7 text-xs gap-1" onClick={() => openEstimateFor()}><Plus className="w-3 h-3" />New estimate</Button>
      </div>
      <div className="flex-1 overflow-auto p-2 space-y-1.5">
        {estimates.length === 0 && (
          <div className="text-center text-xs text-muted-foreground py-12 px-6">
            <Wand2 className="w-6 h-6 mx-auto mb-2 text-warning" />
            No estimates yet. Tap the wand on any price (Materials or Quotes) or "New estimate" to work out a missing size or supplier.
          </div>
        )}
        {estimates.map(e => {
          const real = matches.get(e.id);
          const stale = isStale(e);
          const a = e.autoCalc!;
          return (
            <div key={e.id} data-record-id={e.id}
              className={`rounded-md border px-3 py-2 text-xs ${real ? 'border-success animate-pulse bg-success/10' : 'border-warning/40 bg-warning/5'}`}>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium truncate">{e.description}</span>
                    <span className="text-[9px] font-semibold text-warning bg-warning/15 rounded px-1 py-0.5">AUTO-CALCULATED</span>
                    {stale && <span className="text-[9px] text-destructive bg-destructive/10 rounded px-1 py-0.5 inline-flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />Stale</span>}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    <span className="text-warning">Size {e.size}</span> · {e.unit}{a.packType === 'carton' ? ` (${a.packQty} pcs)` : ''} · <span className="text-warning">{e.supplierName}</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {METHOD_LABEL[a.method]}{a.sourceLabel ? ` from ${a.sourceLabel}` : ''}{a.marginPct ? ` · +${a.marginPct}% margin` : ''} · {a.createdAt.slice(0, 10)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-semibold text-warning">{CURRENCY_FORMAT(e.rate)}</div>
                  <div className="text-[9px] text-muted-foreground">{a.packType === 'carton' ? `per carton (${a.packQty} pcs)` : 'per piece'}</div>
                  <div className="flex gap-0.5 justify-end mt-0.5">
                    <Button variant="ghost" size="icon" onClick={() => onRecalculate(e)} title="Recalculate" aria-label="Recalculate" className="h-6 w-6 text-muted-foreground"><RefreshCw className="w-3 h-3" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => setRemoveId(removeId === e.id ? null : e.id)} title="Remove" aria-label="Remove estimate" className="h-6 w-6 text-destructive/70 hover:text-destructive"><Trash2 className="w-3 h-3" /></Button>
                  </div>
                </div>
              </div>
              {removeId === e.id && (
                <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                  <span className="flex-1">Move this estimate to the recycle bin?</span>
                  <Button size="sm" variant="destructive" className="h-6 text-[10px]" onClick={() => {
                    onChange({ priceDatabase: state.priceDatabase.filter(p => p.id !== e.id), recycleBin: [...(state.recycleBin || []), e] });
                    setRemoveId(null);
                  }}>Remove</Button>
                  <Button size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => setRemoveId(null)}>Cancel</Button>
                </div>
              )}
              {!ownMaterial(e.id) && (
                <div className="mt-1.5 flex items-center gap-2 rounded border border-warning/40 bg-background px-2 py-1 text-[10px]">
                  <span className="flex-1 text-warning">Needs its own material — it's still listed under its source.</span>
                  <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1" onClick={() => onRecalculate(e)}><PackagePlus className="w-3 h-3" />Set up material</Button>
                </div>
              )}
              {stale && !real && (
                <div className="mt-1.5 text-[10px] text-destructive">Older than 90 days — recalculate or request a real quote.</div>
              )}
              {real && (
                <div className="mt-2 rounded border border-success/40 bg-background px-2 py-1.5">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-success"><Sparkles className="w-3 h-3" />Real quote found</div>
                  <div className="grid grid-cols-2 gap-2 mt-1 text-[10px]">
                    <div><div className="text-muted-foreground">Estimate</div>{e.size} · <span className="font-mono">{CURRENCY_FORMAT(e.rate)}</span></div>
                    <div><div className="text-muted-foreground">Quoted ({real.quoteRef || real.quoteDate})</div>{real.size} · <span className="font-mono text-success">{CURRENCY_FORMAT(real.rate)}</span></div>
                  </div>
                  <div className="flex gap-1.5 mt-1.5">
                    <Button size="sm" className="h-6 text-[10px]" onClick={() => setCompare({ est: e, real })}><Check className="w-3 h-3 mr-1" />Compare & decide</Button>
                    <Button size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => dismiss(e, real)}><X className="w-3 h-3 mr-1" />Dismiss</Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Dialog open={!!compare} onOpenChange={o => { if (!o) setCompare(null); }}>
        {compare && (
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-sm">Real quote vs estimate</DialogTitle>
              <DialogDescription className="text-xs">Choose what happens to <b>{ownMaterial(compare.est.id)?.name || compare.est.description}</b>.</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1.5 text-xs">
              <div /><div className="font-semibold text-warning">Estimate (AUTO)</div><div className="font-semibold text-success">Real quote</div>
              <div className="text-muted-foreground">Name</div><div>{ownMaterial(compare.est.id)?.name || '—'}</div><div>{compare.real.description}</div>
              <div className="text-muted-foreground">Description</div><div>{compare.est.description}</div><div>{compare.real.description}</div>
              <div className="text-muted-foreground">Size</div><div>{compare.est.size}</div><div>{compare.real.size}</div>
              <div className="text-muted-foreground">Rate</div><div className="font-mono">{CURRENCY_FORMAT(compare.est.rate)} / {compare.est.unit}</div><div className="font-mono">{CURRENCY_FORMAT(compare.real.rate)} / {compare.real.unit}</div>
              <div className="text-muted-foreground">Supplier</div><div>{compare.est.supplierName}</div><div>{compare.real.supplierName}{compare.real.quoteRef ? ` · ${compare.real.quoteRef}` : ''}</div>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button size="sm" variant="ghost" onClick={() => dismiss(compare.est, compare.real)}><X className="w-3 h-3 mr-1" />Dismiss</Button>
              <Button size="sm" variant="outline" onClick={() => { setCompare(null); toast('Kept both — the estimate stays flagged AUTO'); }}><Copy className="w-3 h-3 mr-1" />Keep both</Button>
              <Button size="sm" onClick={() => accept(compare.est, compare.real)}><Check className="w-3 h-3 mr-1" />Replace with quote</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export function useEstimateFlashCount(db: PriceEntry[]): number {
  return useMemo(() => db.filter(p => p.autoCalc && findQuoteMatch(p, db)).length, [db]);
}
