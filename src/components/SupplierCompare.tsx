import { useState, useMemo } from 'react';
import { CheckCircle2, ArrowDown, TrendingDown, Zap, ChevronDown, ChevronRight, AlertTriangle, Scale, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppState, PriceEntry, SupplierQuote, CURRENCY_FORMAT, normalizeSize, Material, getBestPrice, RateSource } from '../types';
import { toast } from 'sonner';

interface Props {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
}

interface ComparisonRow {
  description: string;
  size: string;
  unit: string;
  /** Map of supplierName → PriceEntry for this item */
  suppliers: Map<string, PriceEntry>;
  /** Cheapest rate among all suppliers */
  cheapestRate: number;
  cheapestSupplier: string;
  /** Savings vs next-cheapest */
  savings: number;
  /** Material ID if linked */
  materialId?: string;
}

export default function SupplierCompare({ state, onChange }: Props) {
  const [expandedSupplier, setExpandedSupplier] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());

  const suppliers = useMemo(() => {
    const names = new Set<string>();
    for (const q of state.supplierQuotes) names.add(q.supplierName);
    return Array.from(names).sort();
  }, [state.supplierQuotes]);

  // Build comparison rows: items that appear in 2+ supplier quotes
  const { rows, supplierTotals, overallCheapest } = useMemo(() => {
    // Group price entries by normalised description+size
    const groups = new Map<string, Map<string, PriceEntry>>();
    
    for (const entry of state.priceDatabase) {
      const key = `${entry.description.toLowerCase().trim()}||${normalizeSize(entry.size)}`;
      if (!groups.has(key)) groups.set(key, new Map());
      const existing = groups.get(key)!.get(entry.supplierName);
      // Keep cheapest per supplier
      if (!existing || entry.rate < existing.rate) {
        groups.get(key)!.set(entry.supplierName, entry);
      }
    }

    // Filter to items in 2+ suppliers
    const compRows: ComparisonRow[] = [];
    for (const [, supplierMap] of groups) {
      if (supplierMap.size < 2) continue;
      const entries = Array.from(supplierMap.values());
      const sorted = [...entries].sort((a, b) => a.rate - b.rate);
      const cheapest = sorted[0];
      const nextCheapest = sorted.length > 1 ? sorted[1] : sorted[0];

      // Find material
      const mat = state.materials.find(m =>
        m.priceEntryIds.some(id => entries.some(e => e.id === id))
      );

      compRows.push({
        description: entries[0].description,
        size: entries[0].size,
        unit: entries[0].unit,
        suppliers: supplierMap,
        cheapestRate: cheapest.rate,
        cheapestSupplier: cheapest.supplierName,
        savings: nextCheapest.rate - cheapest.rate,
        materialId: mat?.id,
      });
    }

    compRows.sort((a, b) => b.savings - a.savings); // Most savings first

    // Calculate totals per supplier (sum of cheapest-available per row)
    const totals = new Map<string, number>();
    for (const s of suppliers) totals.set(s, 0);
    for (const row of compRows) {
      for (const [sup, entry] of row.suppliers) {
        totals.set(sup, (totals.get(sup) || 0) + entry.rate);
      }
    }

    // Overall cheapest supplier
    let cheapestSup = '';
    let cheapestTotal = Infinity;
    for (const [sup, total] of totals) {
      if (total < cheapestTotal) { cheapestTotal = total; cheapestSup = sup; }
    }

    return { rows: compRows, supplierTotals: totals, overallCheapest: cheapestSup };
  }, [state.priceDatabase, state.materials, suppliers]);

  const totalSavings = useMemo(() => {
    return rows.reduce((sum, r) => sum + r.savings, 0);
  }, [rows]);

  const toggleRow = (key: string) => {
    setSelectedRows(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const selectAll = () => {
    if (selectedRows.size === rows.length) setSelectedRows(new Set());
    else setSelectedRows(new Set(rows.map(r => rowKey(r))));
  };

  const rowKey = (r: ComparisonRow) => `${r.description}||${r.size}`;

  // Apply cheapest rates to BOQ items
  const applyCheapest = (targetRows?: ComparisonRow[]) => {
    const toApply = targetRows || rows.filter(r => selectedRows.has(rowKey(r)));
    if (toApply.length === 0) {
      toast.error('No items selected');
      return;
    }

    let updated = 0;
    const newCats = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(item => {
        const desc = (item.overrides?.description || item.description || '').toLowerCase().trim();
        const itemSize = normalizeSize(item.overrides?.size || item.size || '');

        for (const row of toApply) {
          if (desc === row.description.toLowerCase().trim() && itemSize === normalizeSize(row.size)) {
            const cheapestEntry = row.suppliers.get(row.cheapestSupplier);
            if (!cheapestEntry) continue;
            if (item.overrides?.rateOverridden) continue; // Respect manual overrides
            if (item.locked) continue;

            updated++;
            const newOverrides = { ...item.overrides };
            newOverrides.rate = cheapestEntry.rate;
            newOverrides.rateSource = {
              priceEntryId: cheapestEntry.id,
              supplierName: cheapestEntry.supplierName,
              quoteRef: cheapestEntry.quoteRef,
            };
            delete newOverrides.rateOverridden;
            return {
              ...item,
              rate: cheapestEntry.rate,
              rateSource: newOverrides.rateSource,
              overrides: newOverrides,
            };
          }
        }
        return item;
      }),
    }));

    onChange({ categories: newCats });
    toast.success(`Applied cheapest rates to ${updated} BOQ items`);
  };

  // Apply a specific supplier's rate to a specific item
  const applySupplierRate = (row: ComparisonRow, supplierName: string) => {
    const entry = row.suppliers.get(supplierName);
    if (!entry) return;

    let updated = 0;
    const newCats = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(item => {
        const desc = (item.overrides?.description || item.description || '').toLowerCase().trim();
        const itemSize = normalizeSize(item.overrides?.size || item.size || '');
        if (desc !== row.description.toLowerCase().trim() || itemSize !== normalizeSize(row.size)) return item;
        if (item.overrides?.rateOverridden || item.locked) return item;

        updated++;
        const newOverrides = { ...item.overrides };
        newOverrides.rate = entry.rate;
        newOverrides.rateSource = {
          priceEntryId: entry.id,
          supplierName: entry.supplierName,
          quoteRef: entry.quoteRef,
        };
        // Mark as overridden since user chose non-cheapest
        if (supplierName !== row.cheapestSupplier) newOverrides.rateOverridden = true;
        else delete newOverrides.rateOverridden;
        return {
          ...item,
          rate: entry.rate,
          rateSource: newOverrides.rateSource,
          overrides: newOverrides,
        };
      }),
    }));

    onChange({ categories: newCats });
    if (updated > 0) toast.success(`Applied ${supplierName} rate to ${updated} item(s)`);
  };

  if (suppliers.length < 2) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-sm">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
            <Scale className="w-7 h-7 text-primary" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">Compare supplier quotes</h3>
          <p className="text-xs text-muted-foreground">
            Import at least two supplier quotes in the Prices panel to compare rates side-by-side.
          </p>
          <Button size="sm" variant="outline" className="gap-1.5"
            onClick={() => { window.dispatchEvent(new Event('wxp:show-prices')); onChange({ mobileTab: 'prices' }); }}>
            <Database className="w-3.5 h-3.5" /> Open Prices
          </Button>
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-sm">
          <AlertTriangle className="w-10 h-10 text-muted-foreground mx-auto" />
          <h3 className="text-sm font-semibold text-foreground">No Shared Items Found</h3>
          <p className="text-xs text-muted-foreground">
            None of your suppliers quote the same items. Items are matched by description and size across quotes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Summary Cards */}
      <SummaryBar
        suppliers={suppliers}
        supplierTotals={supplierTotals}
        overallCheapest={overallCheapest}
        totalSavings={totalSavings}
        sharedItemCount={rows.length}
      />

      {/* Actions bar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-card/50 shrink-0">
        <Button size="sm" variant="outline" onClick={selectAll} className="text-xs h-7">
          {selectedRows.size === rows.length ? 'Deselect All' : 'Select All'}
        </Button>
        {selectedRows.size > 0 && (
          <Button size="sm" onClick={() => applyCheapest()} className="text-xs h-7 gap-1.5">
            <Zap className="w-3 h-3" />
            Apply Cheapest ({selectedRows.size})
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => applyCheapest(rows)} className="text-xs h-7 gap-1.5 ml-auto">
          <Zap className="w-3 h-3" />
          Apply All Cheapest
        </Button>
      </div>

      {/* Comparison Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-card z-10 border-b border-border">
            <tr>
              <th className="text-left px-3 py-2.5 font-semibold w-8">
                <input
                  type="checkbox"
                  checked={selectedRows.size === rows.length && rows.length > 0}
                  onChange={selectAll}
                  className="rounded border-border"
                />
              </th>
              <th className="text-left px-3 py-2.5 font-semibold">Item</th>
              {suppliers.map(s => (
                <th key={s} className="text-right px-3 py-2.5 font-semibold min-w-[100px]">
                  <div className="flex items-center justify-end gap-1">
                    {s === overallCheapest && <CheckCircle2 className="w-3 h-3 text-success" />}
                    <span className={s === overallCheapest ? 'text-success' : ''}>{s}</span>
                  </div>
                </th>
              ))}
              <th className="text-right px-3 py-2.5 font-semibold min-w-[80px]">Savings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const key = rowKey(row);
              const isSelected = selectedRows.has(key);
              return (
                <ComparisonTableRow
                  key={key}
                  row={row}
                  suppliers={suppliers}
                  isSelected={isSelected}
                  onToggle={() => toggleRow(key)}
                  onApplyRate={applySupplierRate}
                />
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-border bg-muted/30">
            <tr className="font-semibold">
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5">Totals ({rows.length} items)</td>
              {suppliers.map(s => (
                <td key={s} className={`text-right px-3 py-2.5 ${s === overallCheapest ? 'text-success' : ''}`}>
                  {CURRENCY_FORMAT(supplierTotals.get(s) || 0)}
                </td>
              ))}
              <td className="text-right px-3 py-2.5 text-success">
                {CURRENCY_FORMAT(totalSavings)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/* ---- Summary Bar ---- */
function SummaryBar({ suppliers, supplierTotals, overallCheapest, totalSavings, sharedItemCount }: {
  suppliers: string[];
  supplierTotals: Map<string, number>;
  overallCheapest: string;
  totalSavings: number;
  sharedItemCount: number;
}) {
  const cheapestTotal = supplierTotals.get(overallCheapest) || 0;
  const mostExpensiveTotal = Math.max(...Array.from(supplierTotals.values()));

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 px-3 py-3 border-b border-border bg-muted/20 shrink-0">
      <MiniStat
        label="Cheapest Overall"
        value={overallCheapest}
        sub={CURRENCY_FORMAT(cheapestTotal)}
        accent
      />
      <MiniStat
        label="Total Savings"
        value={CURRENCY_FORMAT(totalSavings)}
        sub={`vs next best per item`}
        accent
      />
      <MiniStat
        label="Shared Items"
        value={`${sharedItemCount}`}
        sub={`across ${suppliers.length} suppliers`}
      />
      <MiniStat
        label="Price Spread"
        value={CURRENCY_FORMAT(mostExpensiveTotal - cheapestTotal)}
        sub="most vs least expensive"
      />
    </div>
  );
}

function MiniStat({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-2.5">
      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">{label}</div>
      <div className={`text-sm font-bold mt-0.5 truncate ${accent ? 'text-success' : 'text-foreground'}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>
    </div>
  );
}

/* ---- Comparison Table Row ---- */
function ComparisonTableRow({ row, suppliers, isSelected, onToggle, onApplyRate }: {
  row: ComparisonRow;
  suppliers: string[];
  isSelected: boolean;
  onToggle: () => void;
  onApplyRate: (row: ComparisonRow, supplier: string) => void;
}) {
  return (
    <tr className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${isSelected ? 'bg-primary/5' : ''}`}>
      <td className="px-3 py-2">
        <input type="checkbox" checked={isSelected} onChange={onToggle} className="rounded border-border" />
      </td>
      <td className="px-3 py-2">
        <div className="font-medium text-foreground">{row.description}</div>
        <div className="text-muted-foreground text-[10px]">{row.size} · {row.unit}</div>
      </td>
      {suppliers.map(s => {
        const entry = row.suppliers.get(s);
        if (!entry) {
          return <td key={s} className="text-right px-3 py-2 text-muted-foreground">—</td>;
        }
        const isCheapest = s === row.cheapestSupplier;
        return (
          <td key={s} className="text-right px-3 py-2">
            <button
              onClick={() => onApplyRate(row, s)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono transition-colors
                ${isCheapest
                  ? 'bg-success/10 text-success font-bold hover:bg-success/15'
                  : 'text-foreground hover:bg-muted/50'}`}
              title={`Click to apply ${s} rate`}
            >
              {isCheapest && <CheckCircle2 className="w-3 h-3" />}
              {CURRENCY_FORMAT(entry.rate)}
            </button>
          </td>
        );
      })}
      <td className="text-right px-3 py-2">
        {row.savings > 0 ? (
          <span className="inline-flex items-center gap-1 text-success font-semibold">
            <TrendingDown className="w-3 h-3" />
            {CURRENCY_FORMAT(row.savings)}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}
