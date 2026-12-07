import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { MapPin, User, Ruler, DoorOpen, Layers, Package, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AppState, CURRENCY_FORMAT } from '../types';
import { computeDDT, withLabourFreight } from '../engine';
import { computeFinalList, getOverviewSource, overviewSourceLabel, categorySubtotalFor } from '../lib/finalList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Props {
  state: AppState;
  onChange?: (p: Partial<AppState>) => void;
}

export const CHART_COLORS = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
  'hsl(var(--chart-6))',
  'hsl(var(--chart-7))',
  'hsl(var(--chart-8))',
];

export default function ProjectDashboard({ state, onChange }: Props) {
  const source = getOverviewSource(state);
  const stats = useMemo(() => {
    const final = computeFinalList(state);
    const sub = (cat: AppState['categories'][number]) => categorySubtotalFor(state, cat, source, final);
    const materialsTotal = state.categories.reduce((s, c) => s + sub(c), 0);
    const grandTotal = withLabourFreight(state, materialsTotal);
    const labourAmount = state.costToggles.labour ? materialsTotal * (state.costToggles.labourRate / 100) : 0;
    const freightAmount = state.costToggles.freight ? materialsTotal * (state.costToggles.freightRate / 100) : 0;
    const ddt = computeDDT(state);
    const d = state.dimensions;
    const floorArea = d.length * d.width;
    const OH = 0.9;
    const roofArea = (d.length + OH * 2) * (d.width + OH * 2);

    const catData = state.categories.map((cat, i) => {
      const subtotal = sub(cat);
      const totalItems = cat.items.length;
      const enabledItems = cat.items.filter(it => it.enabled).length;
      const pricedItems = cat.items.filter(it => it.enabled && it.rate > 0).length;
      return {
        id: cat.id,
        label: cat.label,
        subtotal,
        totalItems,
        enabledItems,
        pricedItems,
        pctPriced: totalItems > 0 ? Math.round((pricedItems / totalItems) * 100) : 0,
        color: CHART_COLORS[i % CHART_COLORS.length],
      };
    });

    const totalItems = state.categories.reduce((s, c) => s + c.items.length, 0);
    const enabledItems = state.categories.reduce((s, c) => s + c.items.filter(i => i.enabled).length, 0);
    const pricedItems = state.categories.reduce((s, c) => s + c.items.filter(i => i.enabled && i.rate > 0).length, 0);
    const unlinkedItems = state.categories.reduce((s, c) => s + c.items.filter(i => i.unlinked).length, 0);

    const pieData = catData
      .filter(c => c.subtotal > 0)
      .map(c => ({ name: c.label, value: c.subtotal, color: c.color }));

    return { materialsTotal, grandTotal, labourAmount, freightAmount, ddt, floorArea, roofArea, catData, totalItems, enabledItems, pricedItems, unlinkedItems, pieData };
  }, [state, source]);

  return (
    <div className="h-full overflow-y-auto p-3 space-y-3">
      <ProjectInfoCard state={state} />
      <SourcePicker state={state} source={source} onChange={onChange} />
      <CostDonut data={stats.pieData} total={stats.materialsTotal} />
      <TotalsCard
        materialsTotal={stats.materialsTotal}
        labourAmount={stats.labourAmount}
        freightAmount={stats.freightAmount}
        grandTotal={stats.grandTotal}
        costToggles={state.costToggles}
      />
      <CategoryBars catData={stats.catData} materialsTotal={stats.materialsTotal} />
      <QuickStats
        totalItems={stats.totalItems}
        enabledItems={stats.enabledItems}
        pricedItems={stats.pricedItems}
        unlinkedItems={stats.unlinkedItems}
      />
      <AreaMetrics ddt={stats.ddt} floorArea={stats.floorArea} roofArea={stats.roofArea} />
    </div>
  );
}

/* ─── Sub-components ─── */

function SourcePicker({ state, source, onChange }: { state: AppState; source: string; onChange?: (p: Partial<AppState>) => void }) {
  const hasFinal = computeFinalList(state).rows.length > 0;
  return (
    <div data-tour="overview-source" className="bg-card rounded-lg border border-primary/30 p-3 space-y-1.5">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Showing estimate</p>
      {onChange ? (
        <Select value={source} onValueChange={v => onChange({ overviewSource: v })}>
          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="final" disabled={!hasFinal}>Final List (best price){!hasFinal ? ' — lock rows first' : ''}</SelectItem>
            <SelectItem value="base">Base estimate</SelectItem>
            {state.buildVersions.map(v => <SelectItem key={v.id} value={v.id}>{v.name}{v.supplierName ? ` · ${v.supplierName}` : ''}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : <p className="text-xs font-medium text-foreground">{overviewSourceLabel(state, source)}</p>}
    </div>
  );
}

function ProjectInfoCard({ state }: { state: AppState }) {
  const { project } = state;
  const hasName = project.name.trim().length > 0;
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3 space-y-1.5">
      <p className="text-sm font-bold text-foreground truncate">
        {hasName ? project.name : 'Untitled Project'}
      </p>
      {project.client && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <User className="w-3 h-3 shrink-0" />
          <span className="truncate">{project.client}</span>
        </div>
      )}
      {project.location && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">{project.location}</span>
        </div>
      )}
      {project.referenceNo && (
        <div className="text-[10px] text-muted-foreground font-mono">
          Ref: {project.referenceNo}
        </div>
      )}
    </div>
  );
}

function CostDonut({ data, total }: { data: { name: string; value: number; color: string }[]; total: number }) {
  if (data.length === 0) {
    return (
      <div data-tour="overview-chart" className="bg-card rounded-lg border border-border/60 p-4 flex flex-col items-center justify-center h-[160px]">
        <Layers className="w-6 h-6 text-muted-foreground mb-2" />
        <p className="text-xs text-muted-foreground">No costs yet</p>
      </div>
    );
  }

  return (
    <div data-tour="overview-chart" className="bg-card rounded-lg border border-border/60 p-3">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em] mb-2">Cost Breakdown</p>
      <div className="h-[140px] relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius="55%"
              outerRadius="85%"
              dataKey="value"
              strokeWidth={1}
              stroke="hsl(var(--background))"
            >
              {data.map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const d = payload[0].payload;
                const pct = total > 0 ? ((d.value / total) * 100).toFixed(1) : '0';
                return (
                  <div className="bg-popover border border-border rounded px-2 py-1.5 text-xs shadow-md">
                    <p className="font-semibold text-foreground">{d.name}</p>
                    <p className="text-muted-foreground">{CURRENCY_FORMAT(d.value)} ({pct}%)</p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Materials</span>
          <span className="text-[15px] font-extrabold text-foreground font-mono leading-tight tracking-tight tabular-nums">{CURRENCY_FORMAT(total)}</span>
        </div>
      </div>
      {/* Legend */}
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">{d.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TotalsCard({ materialsTotal, labourAmount, freightAmount, grandTotal, costToggles }: {
  materialsTotal: number; labourAmount: number; freightAmount: number; grandTotal: number;
  costToggles: AppState['costToggles'];
}) {
  return (
    <div data-tour="overview-totals" className="bg-card rounded-lg border border-border/60 p-3 space-y-1.5">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Running Totals</p>
      <TotalRow label="Materials" value={materialsTotal} />
      {costToggles.labour && (
        <TotalRow label={`Labour (${costToggles.labourRate}%)`} value={labourAmount} muted />
      )}
      {costToggles.freight && (
        <TotalRow label={`Freight (${costToggles.freightRate}%)`} value={freightAmount} muted />
      )}
      {costToggles.contingency && (
        <TotalRow label={`Contingency (${costToggles.contingencyRate ?? 7}%)`} value={materialsTotal * ((costToggles.contingencyRate ?? 7) / 100)} muted />
      )}
      <div className="border-t border-border/60 pt-2.5 mt-2">
        <div className="flex justify-between items-baseline">
          <span className="text-xs font-bold text-foreground">Grand Total</span>
          <span className="text-lg font-extrabold text-primary font-mono tracking-tight tabular-nums">{CURRENCY_FORMAT(grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}

function TotalRow({ label, value, muted }: { label: string; value: number; muted?: boolean }) {
  return (
    <div className="flex justify-between items-baseline">
      <span className={`text-xs ${muted ? 'text-muted-foreground' : 'text-foreground/80'}`}>{label}</span>
      <span className="text-xs font-mono text-foreground/80 tabular-nums">{CURRENCY_FORMAT(value)}</span>
    </div>
  );
}

function CategoryBars({ catData, materialsTotal }: {
  catData: { id: string; label: string; subtotal: number; pricedItems: number; totalItems: number; pctPriced: number; color: string }[];
  materialsTotal: number;
}) {
  return (
    <div data-tour="overview-progress" className="bg-card rounded-lg border border-border/60 p-3 space-y-3">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Category Progress</p>
      {catData.map(cat => {
        const pctCost = materialsTotal > 0 ? (cat.subtotal / materialsTotal) * 100 : 0;
        return (
          <div key={cat.id} className="space-y-1">
            <div className="flex justify-between items-baseline gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                <span className="text-[11px] text-foreground/80 truncate font-medium">{cat.label}</span>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground shrink-0 tabular-nums">
                {CURRENCY_FORMAT(cat.subtotal)}
              </span>
            </div>
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, pctCost)}%`, backgroundColor: cat.color }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>{cat.pricedItems}/{cat.totalItems} priced</span>
              <span>{pctCost.toFixed(1)}%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function QuickStats({ totalItems, enabledItems, pricedItems, unlinkedItems }: {
  totalItems: number; enabledItems: number; pricedItems: number; unlinkedItems: number;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <StatCard icon={<Package className="w-3.5 h-3.5" />} label="Total Items" value={totalItems.toString()} color="text-chart-1" />
      <StatCard icon={<CheckCircle2 className="w-3.5 h-3.5" />} label="Priced" value={`${pricedItems}/${enabledItems}`} color="text-chart-3" />
      <StatCard icon={<Layers className="w-3.5 h-3.5" />} label="Active" value={enabledItems.toString()} color="text-chart-2" />
      <StatCard icon={<AlertTriangle className="w-3.5 h-3.5" />} label="Unlinked" value={unlinkedItems.toString()} color="text-chart-5" />
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3 flex items-center gap-3">
      <div className={`${color} w-9 h-9 rounded-lg bg-muted/60 flex items-center justify-center shrink-0`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-sm font-bold font-mono text-foreground leading-tight tabular-nums">{value}</p>
        <p className="text-[10px] text-muted-foreground mt-0.5">{label}</p>
      </div>
    </div>
  );
}

function AreaMetrics({ ddt, floorArea, roofArea }: {
  ddt: ReturnType<typeof computeDDT>; floorArea: number; roofArea: number;
}) {
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3 space-y-1.5">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Key Areas</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <AreaRow icon={<Ruler className="w-3 h-3" />} label="Floor Area" value={floorArea} />
        <AreaRow icon={<Layers className="w-3 h-3" />} label="Roof Area" value={roofArea} />
        <AreaRow icon={<DoorOpen className="w-3 h-3" />} label="Net Wall" value={ddt.netWallArea} />
        <AreaRow icon={<Layers className="w-3 h-3" />} label="Ext Clad" value={ddt.extCladdingArea} />
      </div>
    </div>
  );
}

function AreaRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{icon}</span>
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-[10px] font-mono text-foreground ml-auto">{value.toFixed(1)} m²</span>
    </div>
  );
}
