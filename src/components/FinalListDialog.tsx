import { useMemo } from 'react';
import { Trophy, AlertTriangle, RotateCcw, Lock } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppState, CURRENCY_FORMAT } from '../types';
import { computeFinalList, getFinalSettings, type FinalListResult, type FinalRow } from '../lib/finalList';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
}

export default function FinalListDialog({ open, onOpenChange, state, onChange }: Props) {
  const result = useMemo(() => computeFinalList(state), [state]);
  const settings = getFinalSettings(state);
  const save = (patch: Partial<typeof settings>) => onChange({ finalList: { ...settings, ...patch } });
  const setChoice = (itemId: string, hw: string) => save({ overrides: { ...settings.overrides, [itemId]: hw } });
  const resetRow = (itemId: string) => { const o = { ...settings.overrides }; delete o[itemId]; save({ overrides: o }); };
  const overriddenCount = result.rows.filter(r => r.overridden).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[96vw] h-[88vh] flex flex-col gap-3 p-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Trophy className="w-4 h-4 text-primary" /> Final List — best price</DialogTitle>
          <DialogDescription className="text-xs">
            Locked &amp; complete rows only. The cheapest hardware is picked for each row — click another price to override.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Quantities from</span>
          <Select value={settings.qtySource} onValueChange={v => save({ qtySource: v })}>
            <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="base">Base estimate</SelectItem>
              {state.buildVersions.map(v => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {overriddenCount > 0 && (
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1 ml-auto" onClick={() => save({ overrides: {} })}>
              <RotateCcw className="w-3 h-3" /> Reset all to cheapest ({overriddenCount})
            </Button>
          )}
        </div>

        {result.hardwares.length <= 1 || result.rows.length === 0 ? (
          <EmptyState noHardware={result.hardwares.length <= 1} />
        ) : (
          <>
            <FinalTable result={result} onPick={setChoice} onReset={resetRow} />
            <Footer result={result} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ noHardware }: { noHardware: boolean }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-muted-foreground">
      <Lock className="w-8 h-8" />
      <p className="text-sm font-medium text-foreground">{noHardware ? 'No hardware prices yet' : 'No locked rows yet'}</p>
      <p className="text-xs max-w-sm">
        {noHardware
          ? 'Your builds have no rates of their own yet. Give a build its own rates (Price button, linked rows or typed rates) and it will appear here next to the Base estimate.'
          : 'Turn rows On and lock them in the Estimate — only locked & complete rows go into the Final List.'}
      </p>
    </div>
  );
}

function FinalTable({ result, onPick, onReset }: { result: FinalListResult; onPick: (id: string, hw: string) => void; onReset: (id: string) => void }) {
  return (
    <div className="flex-1 min-h-0 overflow-auto rounded-md border border-border">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-card z-10">
          <tr className="border-b border-border text-muted-foreground">
            <th className="text-left px-2 py-2 font-semibold">No.</th>
            <th className="text-left px-2 py-2 font-semibold">Description</th>
            <th className="text-right px-2 py-2 font-semibold">Qty</th>
            {result.hardwares.map(h => (
              <th key={h.id} className="text-right px-2 py-2 font-semibold whitespace-nowrap" title={`Build: ${h.buildName}`}>{h.name}</th>
            ))}
            <th className="text-right px-2 py-2 font-semibold">Chosen</th>
            <th className="text-right px-2 py-2 font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map(r => <Row key={r.item.id} r={r} result={result} onPick={onPick} onReset={onReset} />)}
        </tbody>
      </table>
    </div>
  );
}

function Row({ r, result, onPick, onReset }: { r: FinalRow; result: FinalListResult; onPick: (id: string, hw: string) => void; onReset: (id: string) => void }) {
  const chosenName = result.hardwares.find(h => h.id === r.chosenId)?.name ?? 'Base rate';
  return (
    <tr className="border-b border-border/50 hover:bg-muted/40">
      <td className="px-2 py-1.5 font-mono text-muted-foreground">{r.item.displayNo || r.item.itemNo}</td>
      <td className="px-2 py-1.5 max-w-[260px] truncate" title={`${r.item.description} ${r.item.size}`}>
        {r.item.description} {r.item.size && r.item.size !== '-' && <span className="text-muted-foreground">{r.item.size}</span>}
      </td>
      <td className="px-2 py-1.5 text-right font-mono">{r.qty} <span className="text-muted-foreground">{r.item.unit}</span></td>
      {result.hardwares.map(h => {
        const p = r.prices[h.id];
        if (p === undefined) {
          return <td key={h.id} className="px-2 py-1.5 text-right"><span className="inline-flex items-center gap-1 text-warning"><AlertTriangle className="w-3 h-3" /> no price</span></td>;
        }
        const chosen = r.chosenId === h.id, cheapest = r.cheapestId === h.id;
        return (
          <td key={h.id} className="px-1 py-1 text-right">
            <button type="button" onClick={() => onPick(r.item.id, h.id)} title={cheapest ? 'Cheapest' : 'Use this price'}
              className={`font-mono px-2 py-1 rounded border transition-colors ${chosen ? 'bg-primary/15 border-primary/50 text-primary font-semibold' : 'border-transparent hover:bg-muted'} ${cheapest && !chosen ? 'text-success' : ''}`}>
              {CURRENCY_FORMAT(p)}{cheapest && ' ★'}
            </button>
          </td>
        );
      })}
      <td className="px-2 py-1.5 text-right whitespace-nowrap">
        <span className="inline-flex items-center gap-1">
          <Badge variant={r.overridden ? 'outline' : 'secondary'} className="text-[10px]">{chosenName}</Badge>
          {r.overridden && (
            <Button size="sm" variant="ghost" className="h-6 w-6 p-0" title="Reset to cheapest" onClick={() => onReset(r.item.id)}>
              <RotateCcw className="w-3 h-3" />
            </Button>
          )}
        </span>
      </td>
      <td className="px-2 py-1.5 text-right font-mono font-semibold">{CURRENCY_FORMAT(r.total)}</td>
    </tr>
  );
}

function Footer({ result }: { result: FinalListResult }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 shrink-0">
      {result.hardwares.map(h => {
        const t = result.hardwareTotals[h.id];
        const saving = t.fullTotal - result.finalTotal;
        return (
          <div key={h.id} className="rounded-md border border-border bg-card p-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">All from {h.name}</p>
            <p className="font-mono text-sm font-semibold">{CURRENCY_FORMAT(t.fullTotal)}</p>
            {t.missing > 0 && <p className="text-[10px] text-warning">{t.missing} row{t.missing === 1 ? '' : 's'} no price (base rate used)</p>}
            {saving > 0.005 && <p className="text-[10px] text-success">Final saves {CURRENCY_FORMAT(saving)}</p>}
          </div>
        );
      })}
      <div className="rounded-md border border-primary/50 bg-primary/10 p-2">
        <p className="text-[10px] uppercase tracking-wider text-primary font-semibold">Final List</p>
        <p className="font-mono text-sm font-bold text-primary">{CURRENCY_FORMAT(result.finalTotal)}</p>
        <p className="text-[10px] text-muted-foreground">Incl. labour/freight {CURRENCY_FORMAT(result.finalGrand)}</p>
      </div>
    </div>
  );
}
