import { Plus, Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppState, BuildVersion, BuildExtraItem, Category, CURRENCY_FORMAT, EstimateItem } from '../types';
import { useViewport } from '../lib/useViewport';
import { getVersionItemQty, getVersionItemRate, getVersionItemTotal, isRemovedInVersion, getVersionCategorySubtotal } from '../engine';

type Upd = (patch: Partial<BuildVersion>) => void;

function NumInput({ value, onCommit, className }: { value: number; onCommit: (n: number) => void; className?: string }) {
  return (
    <Input key={value} type="number" step="any" min={0} defaultValue={value} inputMode="decimal"
      className={`h-7 text-xs text-right font-mono ${className || 'w-24'}`}
      onBlur={e => { const n = parseFloat(e.target.value); if (!isNaN(n) && n >= 0 && n !== value) onCommit(n); else e.target.value = String(value); }}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

const SRC_DOT: Record<string, string> = { quote: 'bg-success', manual: 'bg-warning' };

function SourceTag({ removed, src, dense }: { removed: boolean; src?: string; dense: boolean }) {
  const label = removed ? 'Removed' : src === 'quote' ? 'Quote' : src === 'manual' ? 'Manual' : 'Base price';
  if (dense) return <span title={label} className={`inline-block w-2 h-2 rounded-full ${removed ? 'bg-muted-foreground/40' : SRC_DOT[src || ''] || 'border border-muted-foreground/50'}`} aria-label={label} />;
  if (removed) return <Badge variant="outline" className="text-[10px]">Removed</Badge>;
  if (src === 'quote') return <Badge className="text-[10px]">Quote</Badge>;
  if (src === 'manual') return <Badge variant="secondary" className="text-[10px]">Manual</Badge>;
  return <Badge variant="outline" className="text-[10px] text-muted-foreground">Base price</Badge>;
}

function BaseRow({ item, version, onUpdate, dense }: { item: EstimateItem; version: BuildVersion; onUpdate: Upd; dense: boolean }) {
  const removed = isRemovedInVersion(version, item.id);
  const rate = getVersionItemRate(version, item);
  const src = version.itemRateSources?.[item.id];
  const setRate = (n: number) => onUpdate({
    itemRates: { ...version.itemRates, [item.id]: n },
    itemRateSources: { ...version.itemRateSources, [item.id]: 'manual' },
    itemRateRefs: Object.fromEntries(Object.entries(version.itemRateRefs || {}).filter(([k]) => k !== item.id)),
  });
  const toggle = (on: boolean) => {
    const ids = new Set(version.removedItemIds || []);
    if (on) ids.delete(item.id); else ids.add(item.id);
    onUpdate({ removedItemIds: [...ids] });
  };
  return (
    <tr className={`border-b border-border/40 ${removed ? 'opacity-50' : ''}`}>
      <td className="p-1.5"><Checkbox checked={!removed} onCheckedChange={v => toggle(v === true)} aria-label="Include in this build" /></td>
      <td className={`p-1.5 text-xs ${removed ? 'line-through' : ''} ${dense ? 'max-w-[240px]' : ''}`} title={dense ? [item.description, item.size !== '-' ? item.size : '', item.unit].filter(Boolean).join(' · ') : undefined}>
        {dense ? (
          <div className="truncate">{item.description || <span className="text-muted-foreground italic">No description</span>}<span className="text-[10px] text-muted-foreground ml-1.5">{item.size !== '-' ? item.size : ''} {item.unit}</span></div>
        ) : (<>{item.description || <span className="text-muted-foreground italic">No description</span>}<div className="text-[10px] text-muted-foreground">{item.size !== '-' ? item.size : ''} {item.unit}</div></>)}
      </td>
      <td className="p-1.5 text-right font-mono text-xs">{getVersionItemQty(version, item)}</td>
      {!dense && <td className="p-1.5 text-right font-mono text-xs text-muted-foreground whitespace-nowrap">{CURRENCY_FORMAT(item.rate)}</td>}
      <td className="p-1.5" title={dense ? `Base rate ${CURRENCY_FORMAT(item.rate)}` : undefined}><div className="flex justify-end"><NumInput value={rate} onCommit={setRate} className={dense ? 'w-20 h-6' : undefined} /></div></td>
      <td className={`p-1.5 ${dense ? 'text-center' : ''}`}><SourceTag removed={removed} src={src} dense={dense} /></td>
      <td className="p-1.5 text-right font-mono text-xs whitespace-nowrap">{CURRENCY_FORMAT(getVersionItemTotal(version, item))}</td>
    </tr>
  );
}

function ExtraRow({ x, version, onUpdate, dense }: { x: BuildExtraItem; version: BuildVersion; onUpdate: Upd; dense: boolean }) {
  const set = (p: Partial<BuildExtraItem>) => onUpdate({ extraItems: (version.extraItems || []).map(e => e.id === x.id ? { ...e, ...p } : e) });
  const del = () => onUpdate({ extraItems: (version.extraItems || []).filter(e => e.id !== x.id) });
  return (
    <tr className="border-b border-border/40 bg-primary/5">
      <td className="p-1.5"><Button size="icon" variant="ghost" className="h-7 w-7" onClick={del} aria-label="Delete added item"><Trash2 className="w-3.5 h-3.5" /></Button></td>
      <td className="p-1.5">
        <Input key={x.description} defaultValue={x.description} placeholder="Description" className="h-7 text-xs" autoFocus={!x.description}
          onBlur={e => e.target.value !== x.description && set({ description: e.target.value })} />
        <div className="flex gap-1 mt-1">
          <Input key={x.size} defaultValue={x.size} placeholder="Size" className="h-6 text-[11px]" onBlur={e => e.target.value !== x.size && set({ size: e.target.value })} />
          <Input key={x.unit} defaultValue={x.unit} placeholder="Unit" className="h-6 text-[11px] w-16" onBlur={e => e.target.value !== x.unit && set({ unit: e.target.value })} />
        </div>
      </td>
      <td className="p-1.5"><div className="flex justify-end"><NumInput value={x.qty} onCommit={qty => set({ qty })} className="w-16" /></div></td>
      {!dense && <td className="p-1.5 text-right text-xs text-muted-foreground">—</td>}
      <td className="p-1.5"><div className="flex justify-end"><NumInput value={x.rate} onCommit={rate => set({ rate })} className={dense ? 'w-20 h-6' : undefined} /></div></td>
      <td className={`p-1.5 ${dense ? 'text-center' : ''}`}>{dense ? <span title="Added in this build" className="inline-block w-2 h-2 rounded-full bg-primary" /> : <Badge variant="secondary" className="text-[10px]">Added</Badge>}</td>
      <td className="p-1.5 text-right font-mono text-xs whitespace-nowrap">{CURRENCY_FORMAT(x.qty * x.rate)}</td>
    </tr>
  );
}

function CategoryBlock({ cat, version, onUpdate, dense }: { cat: Category; version: BuildVersion; onUpdate: Upd; dense: boolean }) {
  const cols = dense ? 6 : 7;
  const items = cat.items.filter(i => i.enabled);
  const extras = (version.extraItems || []).filter(x => x.categoryId === cat.id);
  const add = () => onUpdate({ extraItems: [...(version.extraItems || []), { id: `bx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, categoryId: cat.id, description: '', size: '', unit: 'ea', qty: 1, rate: 0 }] });
  return (
    <tbody>
      <tr className="bg-muted/50">
        <td colSpan={cols - 1} className="p-1.5 text-xs font-semibold">{cat.label}</td>
        <td className="p-1.5 text-right font-mono text-xs font-semibold">{CURRENCY_FORMAT(getVersionCategorySubtotal(cat, version))}</td>
      </tr>
      {items.map(i => <BaseRow key={i.id} item={i} version={version} onUpdate={onUpdate} dense={dense} />)}
      {extras.map(x => <ExtraRow key={x.id} x={x} version={version} onUpdate={onUpdate} dense={dense} />)}
      <tr><td colSpan={cols} className="p-1">
        <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1" onClick={add}><Plus className="w-3 h-3" /> {dense ? `Add to ${cat.label}` : `Add item to ${cat.label} (this build only)`}</Button>
      </td></tr>
    </tbody>
  );
}

export default function BuildItemsTab({ state, version, onUpdate }: { state: AppState; version: BuildVersion; onUpdate: Upd }) {
  const cats = state.categories.filter(c => c.items.some(i => i.enabled) || (version.extraItems || []).some(x => x.categoryId === c.id));
  const dense = useViewport() === 'laptop';
  if (cats.length === 0) return <p className="text-sm text-muted-foreground text-center py-10">The base build has no items yet. Add items to the BOQ first.</p>;
  return (
    <table className={`w-full border-collapse ${dense ? 'min-w-[560px] boq-dense' : 'min-w-[640px]'}`}>
      <thead className="sticky top-0 bg-background z-10">
        <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
          <th className="p-1.5 w-8 text-left">In</th>
          <th className="p-1.5 text-left">Item</th>
          <th className="p-1.5 text-right">Qty</th>
          {!dense && <th className="p-1.5 text-right">Base rate</th>}
          <th className="p-1.5 text-right">{dense ? 'Rate' : 'Build rate'}</th>
          <th className={`p-1.5 ${dense ? 'text-center w-8' : 'text-left'}`} title={dense ? 'Green = quote · Amber = manual · Hollow = base price' : undefined}>{dense ? 'Src' : 'Source'}</th>
          <th className="p-1.5 text-right">Total</th>
        </tr>
      </thead>
      {cats.map(c => <CategoryBlock key={c.id} cat={c} version={version} onUpdate={onUpdate} dense={dense} />)}
    </table>
  );
}
