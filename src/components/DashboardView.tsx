import { computeFinalList, openFinalList } from '../lib/finalList';
import { getVersionGrandTotal, withLabourFreight } from '../engine';
import { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { FileText, Download, ShoppingCart, ChevronDown, Printer, AlertTriangle, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { AppState, CURRENCY_FORMAT, PriceEntry } from '../types';
import { getCategorySubtotal, getMaterialsTotal, getGrandTotal } from '../engine';
import { CHART_COLORS } from './ProjectDashboard';
import { generateGenericPdf } from '@/platform/api';
import PurchaseOrderView from './PurchaseOrderView';
import PriceAlerts from './PriceAlerts';
import ReportsView from './ReportsView';

interface Props {
  state: AppState;
}

export default function DashboardView({ state }: Props) {
  const [activeSection, setActiveSection] = useState<'overview' | 'po' | 'alerts' | 'reports'>('overview');

  // Count alerts for badge
  const alertCount = useMemo(() => {
    return state.priceDatabase.filter(p => p.priceHistory && p.priceHistory.length > 0 && p.priceHistory[0].rate !== p.rate).length;
  }, [state.priceDatabase]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Tab bar */}
      <div className="px-3 py-2 border-b border-border/60 flex items-center gap-2 shrink-0 bg-card/30 overflow-x-auto scrollbar-hide">
        <TabBtn active={activeSection === 'overview'} onClick={() => setActiveSection('overview')} icon={<FileText className="w-3.5 h-3.5" />} label="Cost Overview" />
        <TabBtn active={activeSection === 'po'} onClick={() => setActiveSection('po')} icon={<ShoppingCart className="w-3.5 h-3.5" />} label="Purchase Orders" />
        <TabBtn active={activeSection === 'alerts'} onClick={() => setActiveSection('alerts')} icon={<AlertTriangle className="w-3.5 h-3.5" />} label="Price Alerts" badge={alertCount > 0 ? alertCount : undefined} />
        <TabBtn active={activeSection === 'reports'} onClick={() => setActiveSection('reports')} icon={<BarChart3 className="w-3.5 h-3.5" />} label="Reports" />
      </div>
      <div className="flex-1 overflow-auto">
        {activeSection === 'overview' ? <CostOverview state={state} />
         : activeSection === 'po' ? <PurchaseOrderView state={state} />
         : activeSection === 'alerts' ? <PriceAlerts state={state} />
         : <ReportsView state={state} />}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; badge?: number }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors shrink-0 ${active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>
      {icon}{label}
      {badge !== undefined && badge > 0 && (
        <span className={`ml-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-warning/20 text-warning'}`}>
          {badge}
        </span>
      )}
    </button>
  );
}

/* ═══════ Cost Overview Section ═══════ */
function CostOverview({ state }: { state: AppState }) {
  const stats = useMemo(() => {
    const materialsTotal = getMaterialsTotal(state);
    const grandTotal = getGrandTotal(state);
    const labourAmount = state.costToggles.labour ? materialsTotal * (state.costToggles.labourRate / 100) : 0;
    const freightAmount = state.costToggles.freight ? materialsTotal * (state.costToggles.freightRate / 100) : 0;

    const catData = state.categories.map((cat, i) => {
      const subtotal = getCategorySubtotal(cat);
      const itemCount = cat.items.filter(it => it.enabled).length;
      const pct = materialsTotal > 0 ? (subtotal / materialsTotal) * 100 : 0;
      return { id: cat.id, label: cat.label, subtotal, itemCount, pct, color: CHART_COLORS[i % CHART_COLORS.length] };
    });

    const pieData = catData.filter(c => c.subtotal > 0).map(c => ({ name: c.label, value: c.subtotal, color: c.color }));
    const barData = catData.filter(c => c.subtotal > 0).map(c => ({ name: c.label.length > 14 ? c.label.slice(0, 12) + '…' : c.label, fullName: c.label, value: c.subtotal, fill: c.color }));

    return { materialsTotal, grandTotal, labourAmount, freightAmount, catData, pieData, barData };
  }, [state]);

  return (
    <div className="p-4 space-y-5 max-w-5xl mx-auto">
      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <SummaryCard label="Materials Total" value={CURRENCY_FORMAT(stats.materialsTotal)} accent />
        {state.costToggles.labour && <SummaryCard label={`Labour (${state.costToggles.labourRate}%)`} value={CURRENCY_FORMAT(stats.labourAmount)} />}
        {state.costToggles.freight && <SummaryCard label={`Freight (${state.costToggles.freightRate}%)`} value={CURRENCY_FORMAT(stats.freightAmount)} />}
        <SummaryCard label="Grand Total" value={CURRENCY_FORMAT(stats.grandTotal)} accent />
      </div>

      <BuildsFinalSection state={state} />

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pie chart */}
        <div className="bg-card rounded-lg border border-border/60 p-4">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em] mb-3">Cost Breakdown by Category</p>
          {stats.pieData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">No costs yet — add items and rates to your BOQ.</p>
          ) : (
            <div className="h-[240px] relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.pieData} cx="50%" cy="50%" innerRadius="50%" outerRadius="85%" dataKey="value" strokeWidth={2} stroke="hsl(var(--background))">
                    {stats.pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const d = payload[0].payload;
                    const pct = stats.materialsTotal > 0 ? ((d.value / stats.materialsTotal) * 100).toFixed(1) : '0';
                    return (
                      <div className="bg-popover border border-border rounded px-2.5 py-2 text-xs shadow-lg">
                        <p className="font-semibold text-foreground">{d.name}</p>
                        <p className="text-muted-foreground">{CURRENCY_FORMAT(d.value)} ({pct}%)</p>
                      </div>
                    );
                  }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Total</span>
                <span className="text-base font-extrabold text-foreground font-mono">{CURRENCY_FORMAT(stats.materialsTotal)}</span>
              </div>
            </div>
          )}
          {/* Legend */}
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
            {stats.pieData.map((d, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                <span className="text-[10px] text-muted-foreground">{d.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bar chart */}
        <div className="bg-card rounded-lg border border-border/60 p-4 flex flex-col">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em] mb-3">Category Comparison</p>
          {stats.barData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">No data to compare.</p>
          ) : (
            <div className="flex-1 min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.barData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }} interval={0} tickLine={false} tickFormatter={(v: string) => (v.match(/^([A-Z]+)\./)?.[1] ?? v.slice(0, 3))} />
                  <YAxis width={44} axisLine={false} tickLine={false} tickCount={5} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v: number) => v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}K` : v.toString()} />
                  <Tooltip content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-popover border border-border rounded px-2.5 py-2 text-xs shadow-lg">
                        <p className="font-semibold text-foreground">{d.fullName}</p>
                        <p className="text-muted-foreground">{CURRENCY_FORMAT(d.value)}</p>
                      </div>
                    );
                  }} />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {stats.barData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Category summary table */}
      <div className="bg-card rounded-lg border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/40">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Category Summary Table</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 bg-muted/30">
                <th className="text-left px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Category</th>
                <th className="text-right px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Items</th>
                <th className="text-right px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Subtotal</th>
                <th className="text-right px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">% of Total</th>
              </tr>
            </thead>
            <tbody>
              {stats.catData.map(cat => (
                <tr key={cat.id} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-2.5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    <span className="font-medium text-foreground">{cat.label}</span>
                  </td>
                  <td className="text-right px-4 py-2.5 font-mono text-muted-foreground">{cat.itemCount}</td>
                  <td className="text-right px-4 py-2.5 font-mono text-foreground font-medium">{CURRENCY_FORMAT(cat.subtotal)}</td>
                  <td className="text-right px-4 py-2.5 font-mono text-muted-foreground">{cat.pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-muted/40 font-semibold">
                <td className="px-4 py-2.5 text-foreground">Total</td>
                <td className="text-right px-4 py-2.5 font-mono text-foreground">
                  {stats.catData.reduce((s, c) => s + c.itemCount, 0)}
                </td>
                <td className="text-right px-4 py-2.5 font-mono text-primary font-bold">{CURRENCY_FORMAT(stats.materialsTotal)}</td>
                <td className="text-right px-4 py-2.5 font-mono text-foreground">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${accent ? 'border-primary/30 bg-primary/5' : 'border-border/60 bg-card'}`}>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-sm font-extrabold font-mono tabular-nums ${accent ? 'text-primary' : 'text-foreground'}`}>{value}</p>
    </div>
  );
}

/* ═══════ v3.61 Builds & Final totals ═══════ */
function BuildsFinalSection({ state }: { state: AppState }) {
  const final = useMemo(() => computeFinalList(state), [state]);
  const base = getGrandTotal(state);
  const cards: { key: string; label: string; sub?: string; value: number; note?: string; accent?: boolean }[] = [
    { key: 'base', label: 'Base estimate', value: base },
    ...state.buildVersions.map(v => ({ key: v.id, label: v.name, sub: v.supplierName, value: getVersionGrandTotal(state, v) })),
    ...final.hardwares.filter(h => h.id !== 'base').map(h => {
      const t = final.hardwareTotals[h.id];
      return { key: 'hw-' + h.id, label: `All from ${h.name}`, sub: 'locked rows', value: withLabourFreight(state, t.fullTotal), note: t.missing ? `${t.missing} rows no price` : undefined };
    }),
    { key: 'final', label: 'Final List', sub: 'best price', value: final.finalGrand, accent: true },
  ];
  return (
    <div data-tour="builds-final" className="bg-card rounded-lg border border-border/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Builds &amp; Final</p>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={openFinalList}>Open Final List</Button>
      </div>
      {state.buildVersions.length === 0 && final.rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No builds yet — add a build version in the Estimate and price it from a hardware quote.</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {cards.map(c => (
            <div key={c.key} className={`rounded-md border p-2.5 ${c.accent ? 'border-primary/50 bg-primary/10' : 'border-border/60'}`}>
              <p className={`text-[11px] font-medium truncate ${c.accent ? 'text-primary' : 'text-foreground'}`}>{c.label}</p>
              {c.sub && <p className="text-[10px] text-muted-foreground truncate">{c.sub}</p>}
              <p className={`font-mono text-sm font-bold tabular-nums ${c.accent ? 'text-primary' : 'text-foreground'}`}>{CURRENCY_FORMAT(c.value)}</p>
              {c.note && <p className="text-[10px] text-warning">{c.note}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
