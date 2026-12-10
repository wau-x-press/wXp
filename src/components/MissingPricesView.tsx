/** v6.2 Prices ▸ Price missing: items brought in from the Take-Off / SketchUp that have no price yet. Price each once. */
import { useState } from 'react';
import { AppState } from '@/types';
import { isPriceMissing } from '@/takeoff/boq';
import { Button } from '@/components/ui/button';

export default function MissingPricesView({ state, onChange }: { state: AppState; onChange: (p: Partial<AppState>) => void }) {
  const list = (state.priceDatabase || []).filter(isPriceMissing);
  const [draft, setDraft] = useState<Record<string, { rate: string; supplier: string }>>({});
  const save = (id: string) => {
    const d = draft[id];
    const rate = parseFloat(d?.rate || '');
    if (!(rate > 0)) return;
    const today = new Date().toISOString().slice(0, 10);
    onChange({ priceDatabase: state.priceDatabase.map(p => (p.id === id ? { ...p, rate, supplierName: d.supplier || p.supplierName, quoteDate: today } : p)) });
    setDraft(x => { const n = { ...x }; delete n[id]; return n; });
  };
  const inCls = 'h-8 rounded-md border border-border bg-background px-2 text-sm w-full';
  return (
    <div className="h-full overflow-y-auto p-3 space-y-2" data-tour="prices-missing">
      <p className="text-xs text-muted-foreground">Items in your take-off that found no price. Type a rate once: every BOQ row that uses it follows, and the next project finds it too.</p>
      {!list.length && <p className="text-sm text-muted-foreground py-6 text-center">Nothing is missing a price.</p>}
      {list.map(p => (
        <div key={p.id} className="rounded-lg border border-border/60 p-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_auto] items-center">
          <div className="min-w-0"><div className="text-sm font-medium truncate">{p.description}</div><div className="text-[11px] text-muted-foreground">{[p.size, p.unit].filter(Boolean).join(' · ')} <span className="ml-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1">Price missing</span></div></div>
          <input className={inCls} inputMode="decimal" placeholder={`K per ${p.unit || 'unit'}`} aria-label={`Rate for ${p.description}`} value={draft[p.id]?.rate ?? ''} onChange={e => setDraft(x => ({ ...x, [p.id]: { supplier: x[p.id]?.supplier ?? '', rate: e.target.value } }))} onKeyDown={e => e.key === 'Enter' && save(p.id)} />
          <input className={inCls} placeholder="Supplier (optional)" aria-label={`Supplier for ${p.description}`} value={draft[p.id]?.supplier ?? ''} onChange={e => setDraft(x => ({ ...x, [p.id]: { rate: x[p.id]?.rate ?? '', supplier: e.target.value } }))} />
          <Button size="sm" onClick={() => save(p.id)} disabled={!(parseFloat(draft[p.id]?.rate || '') > 0)}>Save</Button>
        </div>
      ))}
    </div>
  );
}
