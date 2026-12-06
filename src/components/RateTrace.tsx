import { ExternalLink, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { PriceEntry, CURRENCY_FORMAT } from '../types';
import { focusRecord } from '../lib/focusRecord';
import { openEstimateFor } from '../lib/autoEstimate';

export type LinkKind = 'quote' | 'material size' | 'My Link' | 'saved description' | 'estimate' | 'manual' | 'base rate' | 'material';

const METHOD: Record<string, string> = { 'size-scale': 'Scaled by size', 'supplier-ratio': 'Supplier ratio', manual: 'Manual', 'smart-scale': 'Smart scale' };

/** Jump to a price entry in the Price Database and highlight it. */
export function goToPriceEntry(entryId: string) {
  window.dispatchEvent(new Event('wxp:show-prices'));
  window.dispatchEvent(new Event('wxp:go-price-entry'));
  focusRecord('price', entryId);
}

export const isEstimated = (e?: PriceEntry | null) => !!e && (!!e.isEstimate || !!e.autoCalc);

export function estimateTrace(e: PriceEntry): string {
  const a = e.autoCalc;
  const parts = ['Auto-estimated'];
  if (a) parts.push(METHOD[a.method] || a.method);
  if (a?.sourceLabel) parts.push(`from ${a.sourceLabel}`);
  if (a?.createdAt) parts.push(`created ${a.createdAt.slice(0, 10)}`);
  return parts.join(' · ');
}

/** Rate text with a subtle dotted underline when its price entry is auto-estimated; hover shows the trace. */
export function EstimatedRate({ entry, children }: { entry?: PriceEntry | null; children: React.ReactNode }) {
  if (!isEstimated(entry)) return <>{children}</>;
  return (
    <HoverCard openDelay={300} closeDelay={80}>
      <HoverCardTrigger asChild>
        <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">{children}</span>
      </HoverCardTrigger>
      <HoverCardContent align="end" className="w-64 p-2.5 text-[11px] space-y-1.5" onClick={e => e.stopPropagation()}>
        <div>{estimateTrace(entry!)}</div>
        <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1" onClick={() => openEstimateFor(entry!.id)}>
          <Wand2 className="w-3 h-3" /> Open estimate
        </Button>
      </HoverCardContent>
    </HoverCard>
  );
}

/** "Linked to" summary shown at the top of a rate picker. */
export function LinkedToCard({ entry, kind, rate, label }: { entry?: PriceEntry | null; kind: LinkKind; rate: number; label?: string }) {
  return (
    <div className="px-3 py-2 border-b border-border bg-primary/5 text-xs space-y-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] uppercase tracking-wider font-semibold text-muted-foreground">Linked to · {kind}</span>
        <span className="font-mono font-semibold text-primary">{CURRENCY_FORMAT(entry?.rate ?? rate)}</span>
      </div>
      {entry ? (
        <>
          <div className="font-semibold truncate">{entry.supplierName || 'No supplier'}</div>
          <div className="truncate">{entry.description} <span className="text-muted-foreground">{entry.size}{entry.unit ? ` · ${entry.unit}` : ''}</span></div>
          <div className="text-[10px] text-muted-foreground truncate">
            {[entry.quoteRef, entry.quoteDate && `Quoted ${entry.quoteDate}`, entry.stockCode].filter(Boolean).join(' · ')}
          </div>
          {isEstimated(entry) && <div className="text-[10px] text-warning truncate">{estimateTrace(entry)}</div>}
          <Button size="sm" variant="outline" className="h-6 mt-1 text-[10px] gap-1" onClick={() => goToPriceEntry(entry.id)}>
            <ExternalLink className="w-3 h-3" /> Go to quote
          </Button>
        </>
      ) : (
        <div className="text-[10px] text-muted-foreground">{kind === 'manual' ? 'Typed rate — not from a quote' : label ? <span className="font-semibold text-foreground text-xs">{label}</span> : 'Follows the base rate'}</div>
      )}
    </div>
  );
}
