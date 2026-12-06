import { useState } from 'react';
import { toast } from 'sonner';
import { Tag, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { AppState, BuildVersion } from '../types';
import { applyQuoteToBuild } from '../lib/buildPricing';
import BuildItemsTab from './BuildItemsTab';
import BuildCompareTab from './BuildCompareTab';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: AppState;
  version: BuildVersion;
  onUpdate: (patch: Partial<BuildVersion>) => void;
}

export default function BuildPricingDialog({ open, onOpenChange, state, version, onUpdate }: Props) {
  const quotes = state.supplierQuotes || [];
  const [quoteId, setQuoteId] = useState<string | undefined>(version.supplierQuoteId);

  const apply = () => {
    const q = quotes.find(x => x.id === quoteId);
    if (!q) return;
    const { patch, matched, unmatched } = applyQuoteToBuild(version, q, state);
    onUpdate(patch);
    toast.success(`${matched} rows priced from ${q.supplierName}`, {
      description: unmatched ? `${unmatched} rows not in this quote keep the base price` : undefined,
    });
  };

  const resetAll = () => {
    onUpdate({ itemRates: {}, itemRateSources: {}, itemRateRefs: {}, supplierQuoteId: undefined, supplierName: undefined });
    setQuoteId(undefined);
    toast('All rates in this build reset to base prices');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[96vw] h-[90vh] flex flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Tag className="w-4 h-4 text-primary" /> Price {version.name}</DialogTitle>
          <DialogDescription>
            Changes here only affect {version.name}. Your base build stays exactly as it is.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
          <span className="text-xs font-medium text-muted-foreground">Hardware quote</span>
          <Select value={quoteId} onValueChange={setQuoteId}>
            <SelectTrigger className="h-8 w-full sm:w-72 text-xs">
              <SelectValue placeholder={quotes.length ? 'Choose a supplier quote…' : 'No supplier quotes yet'} />
            </SelectTrigger>
            <SelectContent>
              {quotes.map(q => (
                <SelectItem key={q.id} value={q.id} className="text-xs">
                  {q.supplierName}{q.quotationNumber || q.quoteRef ? ` · ${q.quotationNumber || q.quoteRef}` : ''}{q.date ? ` · ${q.date}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" className="h-8 text-xs" disabled={!quoteId} onClick={apply}>Apply quote prices</Button>
          <Button size="sm" variant="ghost" className="h-8 text-xs gap-1 ml-auto" onClick={resetAll}>
            <RotateCcw className="w-3 h-3" /> Reset to base prices
          </Button>
          {quotes.length === 0 && (
            <p className="basis-full text-[11px] text-muted-foreground">Import the hardware's quote in the Price Database first, or type the new rates by hand below.</p>
          )}
        </div>

        <Tabs defaultValue="items" className="flex-1 min-h-0 flex flex-col">
          <TabsList className="self-start">
            <TabsTrigger value="items">Items & rates</TabsTrigger>
            <TabsTrigger value="compare">Compare with base</TabsTrigger>
          </TabsList>
          <TabsContent value="items" className="flex-1 min-h-0 overflow-auto mt-2">
            <BuildItemsTab state={state} version={version} onUpdate={onUpdate} />
          </TabsContent>
          <TabsContent value="compare" className="flex-1 min-h-0 overflow-auto mt-2">
            <BuildCompareTab state={state} version={version} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
