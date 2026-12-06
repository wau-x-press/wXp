import { useMemo } from 'react';
import { AlertTriangle, TrendingUp, TrendingDown, Minus, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AppState, CURRENCY_FORMAT, PriceEntry } from '../types';

interface Props {
  state: AppState;
}

interface PriceAlert {
  id: string;
  description: string;
  size: string;
  supplierName: string;
  quoteRef: string;
  currentRate: number;
  previousRate: number;
  changeAmount: number;
  changePct: number;
  direction: 'up' | 'down' | 'same';
  changeDate: string;
  /** Number of BOQ items affected by this price entry */
  affectedItems: number;
}

export default function PriceAlerts({ state }: Props) {
  const alerts = useMemo((): PriceAlert[] => {
    const results: PriceAlert[] = [];

    // Build a set of price entry IDs used in BOQ
    const usedPriceIds = new Map<string, number>();
    for (const cat of state.categories) {
      for (const item of cat.items) {
        const rs = item.overrides.rateSource || item.rateSource;
        if (rs) {
          usedPriceIds.set(rs.priceEntryId, (usedPriceIds.get(rs.priceEntryId) || 0) + 1);
        }
      }
    }

    for (const entry of state.priceDatabase) {
      if (!entry.priceHistory || entry.priceHistory.length === 0) continue;
      const prev = entry.priceHistory[0]; // most recent previous rate
      if (prev.rate === entry.rate) continue;

      const changeAmount = entry.rate - prev.rate;
      const changePct = prev.rate !== 0 ? (changeAmount / prev.rate) * 100 : 0;

      results.push({
        id: entry.id,
        description: entry.description,
        size: entry.size,
        supplierName: entry.supplierName,
        quoteRef: entry.quoteRef,
        currentRate: entry.rate,
        previousRate: prev.rate,
        changeAmount,
        changePct,
        direction: changeAmount > 0 ? 'up' : changeAmount < 0 ? 'down' : 'same',
        changeDate: entry.quoteDate || prev.date,
        affectedItems: usedPriceIds.get(entry.id) || 0,
      });
    }

    // Sort: price increases first (most impactful), then decreases
    results.sort((a, b) => {
      if (a.direction !== b.direction) return a.direction === 'up' ? -1 : 1;
      return Math.abs(b.changePct) - Math.abs(a.changePct);
    });

    return results;
  }, [state.priceDatabase, state.categories]);

  const increases = alerts.filter(a => a.direction === 'up');
  const decreases = alerts.filter(a => a.direction === 'down');
  const totalImpact = alerts.reduce((s, a) => s + a.changeAmount * a.affectedItems, 0);

  if (alerts.length === 0) {
    return (
      <div className="p-6 text-center">
        <AlertTriangle className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">No price changes detected</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          When you update supplier quotes, items with changed rates will appear here so you can see what moved and how it affects your BOQ.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <SummaryCard label="Total Alerts" value={alerts.length.toString()} />
        <SummaryCard label="Price Increases" value={increases.length.toString()} color="text-destructive" icon={<TrendingUp className="w-3.5 h-3.5 text-destructive" />} />
        <SummaryCard label="Price Decreases" value={decreases.length.toString()} color="text-success" icon={<TrendingDown className="w-3.5 h-3.5 text-success" />} />
        <SummaryCard label="Est. BOQ Impact" value={CURRENCY_FORMAT(totalImpact)} color={totalImpact > 0 ? 'text-destructive' : 'text-success'} />
      </div>

      {/* Alerts table */}
      <div className="bg-card rounded-lg border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/40 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-warning" />
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Price Change Alerts</p>
          <Badge variant="secondary" className="text-[9px] ml-auto">{alerts.length}</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 bg-muted/30">
                <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Item</th>
                <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Supplier</th>
                <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Old Rate</th>
                <th className="text-center px-3 py-2 font-semibold text-muted-foreground"></th>
                <th className="text-right px-3 py-2 font-semibold text-muted-foreground">New Rate</th>
                <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Change</th>
                <th className="text-right px-3 py-2 font-semibold text-muted-foreground">BOQ Items</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map(alert => (
                <tr key={alert.id} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                  <td className="px-3 py-2.5">
                    <span className="font-medium text-foreground">{alert.description}</span>
                    {alert.size && <span className="text-muted-foreground ml-1.5 text-[10px]">{alert.size}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{alert.supplierName}</td>
                  <td className="text-right px-3 py-2.5 font-mono text-muted-foreground line-through">{CURRENCY_FORMAT(alert.previousRate)}</td>
                  <td className="text-center px-3 py-2.5">
                    <ArrowRight className="w-3 h-3 text-muted-foreground mx-auto" />
                  </td>
                  <td className="text-right px-3 py-2.5 font-mono text-foreground font-medium">{CURRENCY_FORMAT(alert.currentRate)}</td>
                  <td className="text-right px-3 py-2.5">
                    <span className={`inline-flex items-center gap-1 font-mono font-medium ${alert.direction === 'up' ? 'text-destructive' : 'text-success'}`}>
                      {alert.direction === 'up' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {alert.changePct > 0 ? '+' : ''}{alert.changePct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-right px-3 py-2.5">
                    {alert.affectedItems > 0 ? (
                      <Badge variant="outline" className="text-[9px] border-warning/30 text-warning">
                        {alert.affectedItems} linked
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, color, icon }: { label: string; value: string; color?: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card p-3">
      <div className="flex items-center gap-1.5 mb-1">
        {icon}
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{label}</p>
      </div>
      <p className={`text-sm font-extrabold font-mono tabular-nums ${color || 'text-foreground'}`}>{value}</p>
    </div>
  );
}
