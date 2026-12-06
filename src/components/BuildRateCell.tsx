import { useMemo, useState, type ReactNode } from 'react';
import { Link2, RotateCcw, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Badge } from '@/components/ui/badge';
import type { BuildVersion, Material, PriceEntry } from '../types';
import { moveBuildCell } from '../lib/cellNav';
import { EstimatedRate, LinkedToCard } from './RateTrace';
import { EntryRow, GroupHeader, ShowMore } from './RateSearchDropdown';
import { CURRENCY_FORMAT } from '../types';
import { dupKey } from '../lib/estimateLabel';

export interface BuildRateLink { rate: number; source: 'quote' | 'manual'; priceEntryId?: string; supplierName?: string }

interface Props {
  ver: BuildVersion;
  item: { id: string; description: string; size: string; rate: number };
  priceDatabase: PriceEntry[];
  materials?: Material[];
  removed: boolean;
  disabled?: boolean;
  onChange: (link: BuildRateLink | null) => void;
  /** Laptop compact mode: the trigger shows this total; rate + supplier move into a hover card. */
  compactTotal?: { text: string; changed: boolean };
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9.]+/).filter(w => w.length > 1);
/** First letter of each word: "Window Sill 150mm" → "wsm". Typing "ws" matches. */
const initials = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(w => w[0]).join('');

type Result = { kind: 'price' | 'material'; id: string; entry?: PriceEntry; description: string; size: string; unit: string; rate: number;
  sub: string; estimated: boolean; names: string[]; hay: string };

/** Build-column Rate: follows the base until the row gets its own supplier link or typed rate. */
export default function BuildRateCell({ ver, item, priceDatabase, materials = [], removed, disabled, onChange, compactTotal }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [manual, setManual] = useState('');
  const own = ver.itemRates?.[item.id];
  const hasOwn = own !== undefined;
  const source = ver.itemRateSources?.[item.id];
  const ref = ver.itemRateRefs?.[item.id];
  const rate = hasOwn ? own! : item.rate;
  const differs = hasOwn && Math.abs(rate - item.rate) > 1e-9;
  const linkedEntry = ref?.priceEntryId ? priceDatabase.find(e => e.id === ref.priceEntryId) : undefined;
  const chip = ref?.supplierName || (source === 'manual' ? 'Typed' : ver.supplierName || 'Quote');

  const results = useMemo<Result[]>(() => {
    const rows: Result[] = [
      ...priceDatabase.map(e => ({ kind: 'price' as const, id: e.id, entry: e, description: e.description, size: e.size, unit: e.unit, rate: e.rate,
        sub: e.supplierName || 'No supplier', estimated: !!(e.isEstimate || e.autoCalc),
        names: [e.description, ...(e.aliases || [])], hay: `${e.description} ${e.size} ${e.supplierName} ${(e.aliases || []).join(' ')}` })),
      ...materials.filter(m => m.defaultRate > 0 && !(m.priceEntryIds || []).some(id => priceDatabase.some(e => e.id === id)))
        .map(m => ({ kind: 'material' as const, id: `mat-${m.id}`, description: m.name, size: m.defaultSize, unit: m.unit, rate: m.defaultRate,
          sub: `Material · ${m.group || 'No group'}`, estimated: !!m.isEstimate,
          names: [m.name, ...(m.descriptionAliases || []).map(a => a.label)], hay: `${m.name} ${m.defaultSize} ${m.group} ${(m.descriptionAliases || []).map(a => a.label).join(' ')}` })),
    ];
    const typed = !!q.trim();
    const terms = words(typed ? q : `${item.description} ${item.size}`);
    if (!terms.length) return rows;
    return rows
      .map(r => {
        const hay = r.hay.toLowerCase();
        const inits = r.names.map(initials);
        let score = terms.filter(t => hay.includes(t) || inits.some(i => i.startsWith(t))).length;
        if (!typed && (r.kind === 'material' || r.estimated) && score > 0) score += 0.5;
        return { r, score };
      })
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score || a.r.rate - b.r.rate)
      .map(x => x.r);
  }, [q, priceDatabase, materials, item.description, item.size]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [seeAll, setSeeAll] = useState(false);
  const matByEntry = useMemo(() => {
    const m = new Map<string, Material>();
    for (const mat of materials) for (const id of mat.priceEntryIds || []) m.set(id, mat);
    return m;
  }, [materials]);
  const groups = useMemo(() => {
    const pool = seeAll && !q.trim() ? [
      ...results,
      ...priceDatabase.filter(e => !results.some(r => r.id === e.id)).map(e => ({ kind: 'price' as const, id: e.id, entry: e, description: e.description, size: e.size, unit: e.unit, rate: e.rate, sub: e.supplierName || 'No supplier', estimated: !!(e.isEstimate || e.autoCalc), names: [], hay: '' })),
    ] : results;
    // v3.66 — collapse identical prices (same description, size, unit, supplier, rate); keep the newest
    const othersById = new Map<string, PriceEntry[]>();
    const keep = new Map<string, Result>();
    const deduped: Result[] = [];
    for (const r of pool) {
      if (!r.entry) { deduped.push(r); continue; }
      const k = dupKey(r.entry);
      const prev = keep.get(k);
      if (!prev) { keep.set(k, r); deduped.push(r); othersById.set(r.id, []); continue; }
      const list = othersById.get(prev.id)!;
      if ((r.entry.quoteDate || '') > (prev.entry!.quoteDate || '')) {
        const idx = deduped.indexOf(prev);
        deduped[idx] = r; keep.set(k, r);
        othersById.delete(prev.id); othersById.set(r.id, [...list, prev.entry!]);
      } else list.push(r.entry);
    }
    const sup = (ver.supplierName || '').trim().toLowerCase();
    const isOwnSupplier = (r: Result) => !!r.entry && !!sup && (r.entry.supplierName || '').trim().toLowerCase() === sup;
    const supplier = deduped.filter(isOwnSupplier);
    const rest = deduped.filter(r => !isOwnSupplier(r));
    return {
      othersById,
      supplier,
      mat: rest.filter(r => r.kind === 'material' || (r.entry && matByEntry.has(r.entry.id) && !r.estimated)),
      quote: rest.filter(r => r.entry && !matByEntry.has(r.entry.id) && !r.estimated),
      est: rest.filter(r => r.kind === 'price' && r.estimated),
    };
  }, [results, seeAll, q, priceDatabase, ver.supplierName, matByEntry]);

  if (removed) return <span className="text-muted-foreground">—</span>;

  const pick = (link: BuildRateLink | null) => { onChange(link); setOpen(false); setQ(''); setManual(''); setSeeAll(false); setExpanded({}); };
  const saveManual = () => { const n = parseFloat(manual); if (Number.isFinite(n) && n >= 0) pick({ rate: n, source: 'manual' }); };

  const display = (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={hasOwn ? `text-primary ${differs ? 'font-bold' : 'font-semibold'}` : 'text-muted-foreground'}><EstimatedRate entry={linkedEntry}>{rate.toFixed(2)}</EstimatedRate></span>
      {hasOwn ? (
        <span className="inline-flex items-center gap-1 text-[9px] font-sans text-muted-foreground max-w-[140px] truncate" title={`${chip}${source === 'manual' ? ' (typed rate)' : ''} · base ${item.rate.toFixed(2)}`}>
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${source === 'manual' ? 'bg-warning' : 'bg-success'}`} />
          <span className="truncate">{chip}</span>
        </span>
      ) : null}
    </span>
  );
  const rateInfo = (
    <div className="text-xs space-y-1">
      <div className="flex justify-between gap-3"><span className="text-muted-foreground">Rate</span><span className={`font-mono tabular-nums ${hasOwn ? 'text-primary font-semibold' : ''}`}>{rate.toFixed(2)}</span></div>
      <div className="flex justify-between gap-3"><span className="text-muted-foreground">Base rate</span><span className="font-mono tabular-nums">{item.rate.toFixed(2)}</span></div>
      {hasOwn ? (
        <div className="flex items-center gap-1.5 text-[11px]"><span className={`w-1.5 h-1.5 rounded-full ${source === 'manual' ? 'bg-warning' : 'bg-success'}`} />{chip}{source === 'manual' ? ' (typed)' : ''}</div>
      ) : <div className="text-[11px] text-muted-foreground">Follows the base rate</div>}
      {!disabled && <div className="text-[10px] text-muted-foreground pt-1 border-t border-border">Click to change the rate</div>}
    </div>
  );
  const compactDisplay = compactTotal ? (
    <span className={`whitespace-nowrap font-mono tabular-nums ${compactTotal.changed ? 'text-foreground font-bold' : 'text-muted-foreground'}`}>{compactTotal.text}</span>
  ) : null;
  const withHover = (node: ReactNode) => compactTotal ? (
    <HoverCard openDelay={250} closeDelay={80}>
      <HoverCardTrigger asChild><span className="inline-flex">{node}</span></HoverCardTrigger>
      <HoverCardContent align="end" className="w-52 p-2.5">{rateInfo}</HoverCardContent>
    </HoverCard>
  ) : node;

  if (disabled) return <>{withHover(compactDisplay ?? display)}</>;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {withHover(<PopoverTrigger asChild>
        <button type="button" data-build-rate=""
          onKeyDown={e => { if (e.key === 'Tab' && moveBuildCell(e.currentTarget, e.shiftKey ? -1 : 1)) e.preventDefault(); }}
          title={hasOwn ? `Build rate ${rate.toFixed(2)} · Base rate ${item.rate.toFixed(2)} · click to change` : `Follows base rate ${item.rate.toFixed(2)} · click to link a different supplier`}
          className="group inline-flex items-center gap-1 rounded-sm px-1 -mx-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 transition-colors">
          {!compactTotal && <Link2 className={`w-3 h-3 shrink-0 ${hasOwn ? 'text-primary' : 'text-muted-foreground/60 group-hover:text-muted-foreground'}`} />}
          {compactDisplay ?? display}
        </button>
      </PopoverTrigger>)}
      <PopoverContent align="end" className="w-[420px] max-w-[calc(100vw-2rem)] p-0 text-xs">
        {hasOwn && <LinkedToCard entry={linkedEntry} label={!linkedEntry && source !== 'manual' ? ref?.supplierName : undefined} kind={source === 'manual' ? 'manual' : linkedEntry?.isEstimate || linkedEntry?.autoCalc ? 'estimate' : linkedEntry ? 'quote' : 'material'} rate={rate} />}
        <div className="px-3 py-2 border-b border-border">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Rate for {ver.name}</div>
          <div className="text-[13px] font-medium leading-snug break-words">{item.description}</div>
          {item.size && <div className="text-xs text-muted-foreground break-words">{item.size}</div>}
          <div className="text-[10px] text-muted-foreground">Base rate {item.rate.toFixed(2)}{hasOwn ? ` · now ${rate.toFixed(2)} (${chip})` : ' · following base'}</div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-border">
          <Search className="w-3 h-3 text-muted-foreground" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search prices, materials, estimates…"
            className="flex-1 bg-transparent outline-none text-xs py-1" />
        </div>
        <div className="max-h-80 overflow-auto">
          {([
            ['supplier', ver.supplierName ? `${ver.supplierName} (this build)` : 'This build\'s quote', groups.supplier],
            ['mat', 'Materials', groups.mat],
            ['quote', 'Quotes', groups.quote],
            ['est', 'Estimated', groups.est],
          ] as const).map(([key, label, list]) => {
            if (!list.length) return null;
            const showAllHere = !!q.trim() || seeAll || expanded[key] || key === 'supplier';
            const vis = showAllHere ? list.slice(0, 200) : list.slice(0, 3);
            return (
              <div key={key}>
                <GroupHeader label={label} count={list.length} />
                {vis.map(r => r.entry ? (
                  <div key={r.id} className={ref?.priceEntryId === r.entry.id ? 'bg-primary/10' : ''}>
                    <EntryRow entry={r.entry} material={matByEntry.get(r.entry.id)} isEstimate={r.estimated} priceDatabase={priceDatabase} materials={materials} others={groups.othersById.get(r.id)}
                      onSelect={() => pick({ rate: r.rate, source: 'quote', priceEntryId: r.entry!.id, supplierName: r.entry!.supplierName })} />
                  </div>
                ) : (
                  <button key={r.id} type="button" onClick={() => pick({ rate: r.rate, source: 'quote', supplierName: `${r.description} (material)` })}
                    className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-foreground truncate flex items-center gap-1">{r.description}
                        <Badge variant="secondary" className="h-4 px-1 text-[9px]">Material</Badge>
                        {r.estimated && <span className="text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5 shrink-0">EST</span>}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">{r.size || '—'} · {r.sub}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-primary font-mono font-semibold text-xs">{CURRENCY_FORMAT(r.rate)}</div>
                      <div className="text-[9px] text-muted-foreground">{r.unit}</div>
                    </div>
                  </button>
                ))}
                {!showAllHere && list.length > 3 && <ShowMore open={false} n={list.length - 3} onClick={() => setExpanded(e => ({ ...e, [key]: true }))} />}
              </div>
            );
          })}
          {!groups.supplier.length && !groups.mat.length && !groups.quote.length && !groups.est.length && <div className="px-3 py-4 text-center text-muted-foreground">No matching prices</div>}
          {!q.trim() && (
            <button type="button" onClick={() => setSeeAll(v => !v)} className="w-full px-2.5 py-1.5 text-left text-[10px] text-primary hover:bg-primary/5">
              {seeAll ? 'Show best matches only' : `See all ${priceDatabase.length} prices`}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 px-3 py-2 border-t border-border">
          <input value={manual} onChange={e => setManual(e.target.value)} inputMode="decimal" placeholder="Type rate"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveManual(); } }}
            className="wxp-cell-input h-7 w-24 rounded-sm bg-background ring-1 ring-border focus:ring-primary/40 px-1.5 text-right font-mono tabular-nums outline-none" />
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={saveManual} disabled={!manual.trim()}>Set</Button>
          {hasOwn && (
            <Button size="sm" variant="ghost" className="h-7 text-xs ml-auto gap-1" onClick={() => pick(null)}>
              <RotateCcw className="w-3 h-3" /> Use base rate
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
