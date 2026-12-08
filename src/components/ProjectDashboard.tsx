/**
 * Project Overview (v6.0, new look). Every total says which estimate it is:
 *   BOQ total          — the estimate picked under "Showing estimate" (Final List, Base or a build)
 *   Rough estimate     — Take-Off step 1 (budget price from a few answers)
 *   Take-off materials — the measured take-off elements, priced from the database
 * Then a ring (BOQ rows priced vs not), cost per BOQ category and a "What's left" list that takes
 * you straight to each open job. Fits a narrow window and spreads out when the window is wide.
 */
import { useEffect, useMemo, useState } from 'react';
import { MapPin, User, Ruler, DoorOpen, Layers, CheckCircle2, ChevronRight, ListTodo, CircleDollarSign, Link2Off, ClipboardCheck, FileWarning, ImageOff } from 'lucide-react';
import { scanRemoteImages } from '@/platform/rescueImages';
import { openRescueImages, RESCUE_DONE_EVENT } from './RescueImagesDialog';
import { AppState, CURRENCY_FORMAT } from '../types';
import { computeDDT, withLabourFreight } from '../engine';
import { computeFinalList, getOverviewSource, overviewSourceLabel, categorySubtotalFor } from '../lib/finalList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { normalizeTakeoff } from '@/takeoff/model';
import { computeTakeoff } from '@/takeoff/engine';
import { buildRoughModel, priceTakeoff, ROUGH_DEFAULTS } from '@/takeoff/rough';
import { linkedItems } from '@/takeoff/boq';
import { GOTO_PAGE_EVENT, TOUR_REVEAL_EVENT } from '@/lib/tour';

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

const goPage = (page: string, then?: string) => {
  window.dispatchEvent(new CustomEvent(GOTO_PAGE_EVENT, { detail: page }));
  if (then) setTimeout(() => window.dispatchEvent(new CustomEvent(TOUR_REVEAL_EVENT, { detail: then })), 250);
};

interface Todo { id: string; icon: React.ReactNode; text: string; tone: 'warn' | 'info' | 'bad'; go: () => void; goLabel: string }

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
    const catData = state.categories.map((cat, i) => ({
      id: cat.id, label: cat.label, subtotal: sub(cat),
      enabledItems: cat.items.filter(it => it.enabled).length,
      pricedItems: cat.items.filter(it => it.enabled && it.rate > 0).length,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }));
    const live = state.categories.flatMap(c => c.items.filter(i => i.enabled).map(i => ({ i, c })));
    const enabledItems = live.length;
    const pricedItems = live.filter(x => x.i.rate > 0).length;
    const unpriced = live.filter(x => !(x.i.rate > 0));
    const noQuote = live.filter(x => x.i.rate > 0 && !x.i.rateSource);
    return { materialsTotal, grandTotal, labourAmount, freightAmount, ddt, floorArea, roofArea, catData, enabledItems, pricedItems, unpriced, noQuote };
  }, [state, source]);

  // Take-Off totals (rough estimate and the measured elements), priced from the database
  const takeoff = useMemo(() => {
    const t = normalizeTakeoff(state.takeoff);
    const roughStarted = !!state.takeoff?.rough || !!t.roughApproved;
    const rough = roughStarted ? priceTakeoff(state, { ...t, elements: buildRoughModel({ ...ROUGH_DEFAULTS, ...(t.rough || {}) }) }) : null;
    const measured = t.elements.length ? priceTakeoff(state, t) : null;
    const result = t.elements.length ? computeTakeoff(t) : null;
    const linked = linkedItems(state);
    const notInBoq = result ? result.summary.filter(r => !r.info && !linked.has(r.key)).length : 0;
    return { t, rough, measured, notInBoq, errors: result?.errors.length || 0, roughStarted };
  }, [state.takeoff, state.priceDatabase, state.materials, state.costToggles, state.categories]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pictures still pointing at the old Zite site (only shown while there are any)
  const [oldPics, setOldPics] = useState(0);
  useEffect(() => {
    const scan = () => setOldPics(scanRemoteImages().length);
    const t = setTimeout(scan, 300);
    window.addEventListener(RESCUE_DONE_EVENT, scan);
    return () => { clearTimeout(t); window.removeEventListener(RESCUE_DONE_EVENT, scan); };
  }, []);

  const todos: Todo[] = [];
  const firstCat = (rows: { c: { id: string } }[]) => rows[0]?.c.id || state.categories[0]?.id || 'boq';
  if (!state.project.name.trim()) todos.push({ id: 'name', icon: <FileWarning />, text: 'Give the project a name and client', tone: 'info', go: () => window.dispatchEvent(new Event('wxp:show-settings')), goLabel: 'Settings' });
  if (!takeoff.roughStarted) todos.push({ id: 'rough', icon: <Ruler />, text: 'Fill in the rough estimate (Take-Off step 1)', tone: 'info', go: () => goPage('takeoff', 'takeoff:tab:rough'), goLabel: 'Take-Off' });
  else if (!takeoff.t.roughApproved && !takeoff.t.elements.length) todos.push({ id: 'approve', icon: <ClipboardCheck />, text: 'Client approval, then start the take-off', tone: 'info', go: () => goPage('takeoff', 'takeoff:tab:rough'), goLabel: 'Take-Off' });
  if (takeoff.t.roughApproved && !takeoff.t.elements.length) todos.push({ id: 'elements', icon: <Ruler />, text: 'Add the take-off elements (step 2)', tone: 'info', go: () => goPage('takeoff', 'takeoff:tab:takeoff'), goLabel: 'Measure' });
  if (takeoff.errors) todos.push({ id: 'errors', icon: <FileWarning />, text: `${takeoff.errors} take-off element${takeoff.errors > 1 ? 's' : ''} could not be worked out`, tone: 'bad', go: () => goPage('takeoff', 'takeoff:tab:takeoff'), goLabel: 'Fix' });
  if (takeoff.notInBoq) todos.push({ id: 'toboq', icon: <ClipboardCheck />, text: `${takeoff.notInBoq} take-off row${takeoff.notInBoq > 1 ? 's are' : ' is'} not in the BOQ yet`, tone: 'warn', go: () => goPage('takeoff', 'takeoff:tab:summary'), goLabel: 'Summary' });
  if (takeoff.measured && takeoff.measured.unpriced) todos.push({ id: 'tounpriced', icon: <CircleDollarSign />, text: `${takeoff.measured.unpriced} take-off item${takeoff.measured.unpriced > 1 ? 's have' : ' has'} no price in the database`, tone: 'warn', go: () => window.dispatchEvent(new Event('wxp:show-prices')), goLabel: 'Prices' });
  if (stats.unpriced.length) todos.push({ id: 'unpriced', icon: <CircleDollarSign />, text: `${stats.unpriced.length} BOQ row${stats.unpriced.length > 1 ? 's have' : ' has'} no rate`, tone: 'warn', go: () => goPage(firstCat(stats.unpriced)), goLabel: 'Go' });
  if (oldPics) todos.push({ id: 'zite', icon: <ImageOff />, text: `${oldPics} picture${oldPics > 1 ? 's' : ''} still point to the old Zite app`, tone: 'info', go: openRescueImages, goLabel: 'Fix' });
  if (stats.noQuote.length) todos.push({ id: 'noquote', icon: <Link2Off />, text: `${stats.noQuote.length} priced row${stats.noQuote.length > 1 ? 's are' : ' is'} not linked to a supplier quote`, tone: 'info', go: () => goPage(firstCat(stats.noQuote)), goLabel: 'Go' });

  const hasAreas = stats.floorArea > 0;
  return (
    <div className="h-full overflow-y-auto p-3 wxp-overview">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))] items-start">
        <ProjectInfoCard state={state} />
        <div className="contents">
          <Kpi tour="overview-source" label="BOQ total" value={stats.grandTotal} accent
            sub={<SourcePicker state={state} source={source} onChange={onChange} />} />
          <Kpi label="Rough estimate" value={takeoff.rough?.grand ?? null}
            sub={takeoff.rough ? `Take-Off step 1 · ${takeoff.t.roughApproved ? 'client approved' : 'not approved yet'}` : 'Not started — Take-Off step 1'}
            onClick={() => goPage('takeoff', 'takeoff:tab:rough')} />
          <Kpi label="Take-off materials" value={takeoff.measured?.materials ?? null}
            sub={takeoff.measured ? `${takeoff.t.elements.length} element${takeoff.t.elements.length > 1 ? 's' : ''} · materials only, before labour` : 'No elements measured yet'}
            onClick={() => goPage('takeoff', 'takeoff:tab:summary')} />
        </div>
        <WhatsLeft todos={todos} />
        <PricedRing priced={stats.pricedItems} total={stats.enabledItems} />
        <CategoryBars catData={stats.catData} materialsTotal={stats.materialsTotal} />
        <TotalsCard
          materialsTotal={stats.materialsTotal}
          labourAmount={stats.labourAmount}
          freightAmount={stats.freightAmount}
          grandTotal={stats.grandTotal}
          costToggles={state.costToggles}
        />
        {hasAreas && <AreaMetrics ddt={stats.ddt} floorArea={stats.floorArea} roofArea={stats.roofArea} />}
      </div>
    </div>
  );
}

/* ─── Sub-components ─── */

const card = 'wxp-card rounded-xl border border-border/60 bg-card p-3';

function Kpi({ label, value, sub, accent, tour, onClick }: { label: string; value: number | null; sub: React.ReactNode; accent?: boolean; tour?: string; onClick?: () => void }) {
  return (
    <div data-tour={tour} className={`${card} ${accent ? 'border-primary/40 bg-gradient-to-br from-primary/15 to-card' : ''}`}>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">{label}</p>
        {onClick && <button type="button" onClick={onClick} className="text-[10px] text-primary hover:underline flex items-center">Open <ChevronRight className="w-3 h-3" /></button>}
      </div>
      <p className={`mt-1 font-extrabold font-mono tabular-nums tracking-tight leading-none ${value == null ? 'text-lg text-muted-foreground' : accent ? 'text-[26px] text-primary' : 'text-[22px] text-foreground'}`}>
        {value == null ? '—' : CURRENCY_FORMAT(value)}
      </p>
      <div className="mt-1.5 text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function WhatsLeft({ todos }: { todos: Todo[] }) {
  const tone = { warn: 'text-warning', info: 'text-primary', bad: 'text-destructive' };
  return (
    <div data-tour="overview-todo" className={card}>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em] flex items-center gap-1.5"><ListTodo className="w-3.5 h-3.5 text-primary" /> What's left</p>
      {todos.length === 0 ? (
        <p className="mt-2 text-xs text-success flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Nothing left — every row is priced and the take-off is in the BOQ.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {todos.map(t => (
            <li key={t.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 bg-muted/40">
              <span className={`${tone[t.tone]} shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5`}>{t.icon}</span>
              <span className="text-xs flex-1 min-w-0">{t.text}</span>
              <button type="button" onClick={t.go} className="text-[11px] font-semibold text-primary hover:underline shrink-0 flex items-center">{t.goLabel}<ChevronRight className="w-3 h-3" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PricedRing({ priced, total }: { priced: number; total: number }) {
  const pct = total ? priced / total : 0;
  const R = 42, C = 2 * Math.PI * R;
  return (
    <div data-tour="overview-chart" className={`${card} flex items-center gap-3`}>
      <div className="text-center min-w-[64px]">
        <p className="text-xl font-extrabold font-mono tabular-nums">{priced}</p>
        <p className="text-[10px] text-muted-foreground">rows priced</p>
      </div>
      <div className="relative w-[110px] h-[110px] shrink-0 mx-auto" role="img" aria-label={`${Math.round(pct * 100)} % of BOQ rows have a rate`}>
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          <circle cx="50" cy="50" r={R} fill="none" stroke="hsl(var(--muted))" strokeWidth="9" />
          {pct > 0 && <circle cx="50" cy="50" r={R} fill="none" stroke="hsl(var(--primary))" strokeWidth="9" strokeLinecap="round"
            strokeDasharray={`${C * pct} ${C}`} style={{ transition: 'stroke-dasharray .4s' }} />}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-extrabold">{total ? Math.round(pct * 100) : 0}%</span>
          <span className="text-[9px] uppercase tracking-wider text-muted-foreground">priced</span>
        </div>
      </div>
      <div className="text-center min-w-[64px]">
        <p className={`text-xl font-extrabold font-mono tabular-nums ${total - priced ? 'text-warning' : ''}`}>{total - priced}</p>
        <p className="text-[10px] text-muted-foreground">need a rate</p>
      </div>
    </div>
  );
}

function CategoryBars({ catData, materialsTotal }: { catData: { id: string; label: string; subtotal: number; enabledItems: number; pricedItems: number; color: string }[]; materialsTotal: number }) {
  const max = Math.max(1, ...catData.map(c => c.subtotal));
  const shown = catData.filter(c => c.enabledItems > 0 || c.subtotal > 0);
  return (
    <div data-tour="overview-progress" className={card}>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Cost per BOQ category</p>
      {shown.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">No BOQ rows yet. Add rows in the BOQ or send them from the Take-Off summary.</p> : (
        <div className="mt-2 space-y-2">
          {shown.map(c => (
            <button key={c.id} type="button" onClick={() => goPage(c.id)} className="w-full text-left group">
              <div className="flex justify-between text-[11px] gap-2">
                <span className="truncate group-hover:text-primary">{c.label}</span>
                <span className="font-mono tabular-nums text-foreground/80 shrink-0">{CURRENCY_FORMAT(c.subtotal)}</span>
              </div>
              <div className="h-2 rounded-full bg-muted mt-1 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${(c.subtotal / max) * 100}%`, background: c.color }} />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
                <span>{c.pricedItems}/{c.enabledItems} priced</span>
                <span>{materialsTotal > 0 ? ((c.subtotal / materialsTotal) * 100).toFixed(0) : 0}%</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SourcePicker({ state, source, onChange }: { state: AppState; source: string; onChange?: (p: Partial<AppState>) => void }) {
  const hasFinal = computeFinalList(state).rows.length > 0;
  return onChange ? (
    <Select value={source} onValueChange={v => onChange({ overviewSource: v })}>
      <SelectTrigger className="h-7 text-[11px] mt-0.5" aria-label="Which estimate the BOQ total shows"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="final" disabled={!hasFinal}>Final List (best price){!hasFinal ? ' — lock rows first' : ''}</SelectItem>
        <SelectItem value="base">Base estimate</SelectItem>
        {state.buildVersions.map(v => <SelectItem key={v.id} value={v.id}>{v.name}{v.supplierName ? ` · ${v.supplierName}` : ''}</SelectItem>)}
      </SelectContent>
    </Select>
  ) : <span>{overviewSourceLabel(state, source)}</span>;
}

function ProjectInfoCard({ state }: { state: AppState }) {
  const { project } = state;
  const hasName = project.name.trim().length > 0;
  return (
    <div className={`${card} space-y-1`}>
      <p className="text-sm font-bold text-foreground truncate">{hasName ? project.name : 'Untitled Project'}</p>
      {project.client && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><User className="w-3 h-3 shrink-0" /><span className="truncate">{project.client}</span></div>}
      {project.location && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{project.location}</span></div>}
      {project.referenceNo && <div className="text-[10px] text-muted-foreground font-mono">Ref: {project.referenceNo}</div>}
    </div>
  );
}

function TotalsCard({ materialsTotal, labourAmount, freightAmount, grandTotal, costToggles }: {
  materialsTotal: number; labourAmount: number; freightAmount: number; grandTotal: number;
  costToggles: AppState['costToggles'];
}) {
  return (
    <div data-tour="overview-totals" className={`${card} space-y-1.5`}>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">BOQ total — breakdown</p>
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
          <span className="text-xs font-bold text-foreground">BOQ total</span>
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
