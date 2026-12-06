import { useState } from 'react';
import { useRevealField } from '../lib/focusRecord';
import { ChevronDown, ChevronRight, Plus, Trash2, Pencil } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppState, Dimensions, Opening, CostToggles, CladdingConfig, QuoteReference, CURRENCY_FORMAT } from '../types';
import { computeDDT } from '../engine';
import MobileEditDialog from './MobileEditDialog';

interface LeftPanelProps {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
  isMobile?: boolean;
}

export default function LeftPanel({ state, onChange, isMobile }: LeftPanelProps) {
  const mobile = isMobile ?? (state.viewMode === 'mobile');

  if (mobile) {
    return <MobileSetupView state={state} onChange={onChange} />;
  }

  return (
    <div className="h-full overflow-y-auto p-3 md:p-3.5 space-y-3">
      <ProjectSection state={state} onChange={onChange} />
      <CostToggleSection toggles={state.costToggles} onChange={t => onChange({ costToggles: t })} />
      <DimensionsSection dims={state.dimensions} onChange={d => onChange({ dimensions: d })} />
      <OpeningsSection openings={state.openings} onChange={o => onChange({ openings: o })} />
      <CladdingSection cladding={state.cladding} onChange={c => onChange({ cladding: c })} />
      <QuoteRefSection state={state} onChange={onChange} />
      <DDTSection state={state} />
    </div>
  );
}

/* ---- Mobile: Compact summary view + popup edit ---- */
function MobileSetupView({ state, onChange }: { state: AppState; onChange: (partial: Partial<AppState>) => void }) {
  const [editSection, setEditSection] = useState<string | null>(null);
  useRevealField(f => { if (f.startsWith('project.')) setEditSection('project'); });
  const ddt = computeDDT(state);
  const dims = state.dimensions;
  const p = state.project;

  return (
    <div className="h-full overflow-y-auto p-3 space-y-2">
      {/* Project Details - compact view */}
      <CompactCard title="Project Details" onEdit={() => setEditSection('project')}>
        <div className="text-xs space-y-0.5">
          <div className="font-semibold text-foreground truncate">{p.name || 'Untitled'}</div>
          <div className="text-muted-foreground">{p.client || '—'} · {p.location || '—'}</div>
          <div className="text-muted-foreground">{p.contractor || '—'} · {p.referenceNo || '—'}</div>
        </div>
      </CompactCard>

      {/* Cost Toggles - compact view */}
      <CompactCard title="Cost Toggles" onEdit={() => setEditSection('cost')}>
        <div className="flex flex-wrap gap-2 text-[10px]">
          <StatusPill label="Labour" on={state.costToggles.labour} detail={`${state.costToggles.labourRate}%`} />
          <StatusPill label="Freight" on={state.costToggles.freight} detail={`${state.costToggles.freightRate}%`} />
          <StatusPill label="Wall Linings" on={state.costToggles.wallLinings} />
          <StatusPill label="Roofing" on={state.costToggles.roofing} />
        </div>
      </CompactCard>

      {/* Dimensions - compact view */}
      <CompactCard title="Dimensions" onEdit={() => setEditSection('dims')}>
        <div className="grid grid-cols-4 gap-1 text-[10px]">
          {dims.mode === 'simple' ? (
            <>
              <MiniStat label="L" value={`${dims.length}m`} />
              <MiniStat label="W" value={`${dims.width}m`} />
              <MiniStat label="H" value={`${dims.height}m`} />
              <MiniStat label="Part" value={`${dims.partitionLM}LM`} />
            </>
          ) : (
            <div className="col-span-4 text-muted-foreground">{dims.walls.length} wall(s) defined</div>
          )}
        </div>
      </CompactCard>

      {/* Openings - compact view */}
      <CompactCard title={`Openings (${state.openings.length})`} onEdit={() => setEditSection('openings')}>
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          {state.openings.slice(0, 6).map(o => (
            <span key={o.id} className="bg-muted/60 rounded px-1.5 py-0.5">
              <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${o.type === 'door' ? 'bg-chart-2' : 'bg-chart-1'}`} />
              {o.label} ×{o.qty}
            </span>
          ))}
          {state.openings.length > 6 && <span className="text-muted-foreground">+{state.openings.length - 6} more</span>}
          {state.openings.length === 0 && <span className="text-muted-foreground">None</span>}
        </div>
      </CompactCard>

      {/* Cladding - compact view */}
      <CompactCard title="Cladding" onEdit={() => setEditSection('cladding')}>
        <div className="flex gap-3 text-[10px] text-muted-foreground">
          <span>Int: <span className="text-foreground font-medium">{state.cladding.interior}</span></span>
          <span>Ext: <span className="text-foreground font-medium">{state.cladding.exterior}</span></span>
        </div>
      </CompactCard>

      {/* DDT Summary - compact view (read-only) */}
      <div className="bg-card rounded-lg border border-border/60 p-3">
        <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.1em] mb-2">DDT Summary</div>
        <div className="grid grid-cols-3 gap-1 text-[10px]">
          <MiniStat label="Gross Wall" value={`${ddt.grossWallArea.toFixed(1)}m²`} />
          <MiniStat label="Net Wall" value={`${ddt.netWallArea.toFixed(1)}m²`} />
          <MiniStat label="Ext Clad" value={`${ddt.extCladdingArea.toFixed(1)}m²`} />
        </div>
      </div>

      {/* Edit Dialogs */}
      <MobileEditDialog open={editSection === 'project'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Project Details">
        <ProjectFormFields state={state} onChange={onChange} />
      </MobileEditDialog>

      <MobileEditDialog open={editSection === 'cost'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Cost Toggles">
        <CostToggleForm toggles={state.costToggles} onChange={t => onChange({ costToggles: t })} />
      </MobileEditDialog>

      <MobileEditDialog open={editSection === 'dims'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Dimensions">
        <DimensionsForm dims={state.dimensions} onChange={d => onChange({ dimensions: d })} />
      </MobileEditDialog>

      <MobileEditDialog open={editSection === 'openings'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Openings">
        <OpeningsForm openings={state.openings} onChange={o => onChange({ openings: o })} />
      </MobileEditDialog>

      <MobileEditDialog open={editSection === 'cladding'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Cladding">
        <CladdingForm cladding={state.cladding} onChange={c => onChange({ cladding: c })} />
      </MobileEditDialog>
    </div>
  );
}

function CompactCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="bg-card rounded-lg border border-border/60 p-3 active:bg-muted/40 transition-colors cursor-pointer w-full text-left" onClick={onEdit}>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.1em]">{title}</span>
        <Pencil className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
      </div>
      {children}
    </button>
  );
}

function StatusPill({ label, on, detail }: { label: string; on: boolean; detail?: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 font-medium ${on ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'}`}>
      {label}{on && detail ? ` ${detail}` : on ? ' ✓' : ' ✗'}
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/40 rounded px-2 py-1">
      <div className="text-[8px] text-muted-foreground uppercase">{label}</div>
      <div className="font-mono font-bold text-foreground">{value}</div>
    </div>
  );
}

/* ---- Form components used in both desktop sections and mobile dialogs ---- */

function ProjectFormFields({ state, onChange }: LeftPanelProps) {
  const set = (k: string, v: string) => onChange({ project: { ...state.project, [k]: v } });
  const fields = [
    { key: 'name', label: 'Project Name' },
    { key: 'location', label: 'Location' },
    { key: 'client', label: 'Client' },
    { key: 'contractor', label: 'Contractor' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'referenceNo', label: 'Reference No' },
  ];
  return (
    <div className="grid grid-cols-1 gap-3">
      {fields.map(f => (
        <div key={f.key}>
          <Label className="text-xs text-muted-foreground">{f.label}</Label>
          <Input data-field={`project.${f.key}`} type={f.type || 'text'} value={(state.project as unknown as Record<string, string>)[f.key]}
            onChange={e => set(f.key, e.target.value)} className="h-10 text-sm bg-muted border-border mt-1" />
        </div>
      ))}
    </div>
  );
}

function CostToggleForm({ toggles, onChange }: { toggles: CostToggles; onChange: (t: CostToggles) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <ToggleRow label="Labour" checked={toggles.labour} onCheck={v => onChange({ ...toggles, labour: v })} />
        {toggles.labour && (
          <div className="flex items-center gap-2 ml-6">
            <Label className="text-xs text-muted-foreground">Rate %</Label>
            <Input type="number" value={toggles.labourRate} onChange={e => onChange({ ...toggles, labourRate: parseFloat(e.target.value) || 0 })} className="h-9 w-20 text-sm bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Remote Morobe: 30–45%</span>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <ToggleRow label="Freight" checked={toggles.freight} onCheck={v => onChange({ ...toggles, freight: v })} />
        {toggles.freight && (
          <div className="flex items-center gap-2 ml-6">
            <Label className="text-xs text-muted-foreground">Rate %</Label>
            <Input type="number" value={toggles.freightRate} onChange={e => onChange({ ...toggles, freightRate: parseFloat(e.target.value) || 0 })} className="h-9 w-20 text-sm bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Remote Morobe: 12–20%</span>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <ToggleRow label="Contingency" checked={!!toggles.contingency} onCheck={v => onChange({ ...toggles, contingency: v, contingencyRate: toggles.contingencyRate ?? 7 })} />
        {toggles.contingency && (
          <div className="flex items-center gap-2 ml-6">
            <Label className="text-xs text-muted-foreground">Rate %</Label>
            <Input type="number" value={toggles.contingencyRate ?? 7} onChange={e => onChange({ ...toggles, contingencyRate: parseFloat(e.target.value) || 0 })} className="h-9 w-20 text-sm bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Typical: 5–10%</span>
          </div>
        )}
      </div>
      <ToggleRow label="Wall Linings" checked={toggles.wallLinings} onCheck={v => onChange({ ...toggles, wallLinings: v })} />
      <ToggleRow label="Roofing" checked={toggles.roofing} onCheck={v => onChange({ ...toggles, roofing: v })} />
    </div>
  );
}

function DimensionsForm({ dims, onChange }: { dims: Dimensions; onChange: (d: Dimensions) => void }) {
  const set = (k: keyof Dimensions, v: number) => onChange({ ...dims, [k]: v });
  return (
    <div className="space-y-3">
      <div className="flex gap-1 mb-2">
        <button className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${dims.mode === 'simple' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`} onClick={() => onChange({ ...dims, mode: 'simple' })}>Simple</button>
        <button className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${dims.mode === 'detailed' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`} onClick={() => onChange({ ...dims, mode: 'detailed' })}>Detailed</button>
      </div>
      {dims.mode === 'simple' ? (
        <div className="grid grid-cols-2 gap-3">
          {[{ k: 'length', l: 'Length (m)' }, { k: 'width', l: 'Width (m)' }, { k: 'height', l: 'Height (m)' }, { k: 'partitionLM', l: 'Partition LM' }].map(f => (
            <div key={f.k}>
              <Label className="text-xs text-muted-foreground">{f.l}</Label>
              <Input type="number" step="0.01" value={(dims as unknown as Record<string, number>)[f.k]}
                onChange={e => set(f.k as keyof Dimensions, parseFloat(e.target.value) || 0)} className="h-10 text-sm bg-muted border-border font-mono mt-1" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {dims.walls.map((w, i) => (
            <div key={w.id} className="flex gap-2 items-center">
              <Input value={w.label} className="h-9 text-sm flex-1 bg-muted" onChange={e => { const walls = [...dims.walls]; walls[i] = { ...w, label: e.target.value }; onChange({ ...dims, walls }); }} />
              <Input type="number" value={w.length} className="h-9 text-sm w-20 bg-muted font-mono" onChange={e => { const walls = [...dims.walls]; walls[i] = { ...w, length: parseFloat(e.target.value) || 0 }; onChange({ ...dims, walls }); }} />
              <button onClick={() => onChange({ ...dims, walls: dims.walls.filter((_, j) => j !== i) })} className="text-destructive" aria-label={`Delete ${w.label}`}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" className="text-xs h-8 gap-1" onClick={() => onChange({ ...dims, walls: [...dims.walls, { id: `w${Date.now()}`, label: `Wall ${dims.walls.length + 1}`, length: 3, height: dims.height }] })}>
            <Plus className="w-3 h-3" /> Add Wall
          </Button>
        </div>
      )}
    </div>
  );
}

function OpeningsForm({ openings, onChange }: { openings: Opening[]; onChange: (o: Opening[]) => void }) {
  const add = (type: 'door' | 'window') => onChange([...openings, { id: `o${Date.now()}`, type, label: type === 'door' ? 'New Door' : 'New Window', width: type === 'door' ? 0.82 : 1.2, height: type === 'door' ? 2.04 : 0.9, qty: 1 }]);
  const update = (i: number, partial: Partial<Opening>) => { const next = [...openings]; next[i] = { ...next[i], ...partial }; onChange(next); };
  const remove = (i: number) => onChange(openings.filter((_, j) => j !== i));

  return (
    <div className="space-y-3">
      {openings.map((o, i) => (
        <div key={o.id} className="bg-muted/30 rounded-lg p-3 space-y-2">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full shrink-0 ${o.type === 'door' ? 'bg-chart-2' : 'bg-chart-1'}`} />
            <Input value={o.label} className="h-9 text-sm flex-1 bg-muted" onChange={e => update(i, { label: e.target.value })} />
            <button onClick={() => remove(i)} className="text-destructive shrink-0" aria-label={`Delete ${o.label}`}><Trash2 className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label className="text-[10px] text-muted-foreground">Width</Label>
              <Input type="number" step="0.01" value={o.width} className="h-9 text-sm bg-muted font-mono" onChange={e => update(i, { width: parseFloat(e.target.value) || 0 })} />
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Height</Label>
              <Input type="number" step="0.01" value={o.height} className="h-9 text-sm bg-muted font-mono" onChange={e => update(i, { height: parseFloat(e.target.value) || 0 })} />
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Qty</Label>
              <Input type="number" value={o.qty} className="h-9 text-sm bg-muted font-mono" onChange={e => update(i, { qty: parseInt(e.target.value) || 0 })} />
            </div>
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="text-xs h-9 gap-1 flex-1" onClick={() => add('door')}><Plus className="w-3 h-3" /> Door</Button>
        <Button size="sm" variant="outline" className="text-xs h-9 gap-1 flex-1" onClick={() => add('window')}><Plus className="w-3 h-3" /> Window</Button>
      </div>
    </div>
  );
}

function CladdingForm({ cladding, onChange }: { cladding: CladdingConfig; onChange: (c: CladdingConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <Label className="text-xs text-muted-foreground">Interior Lining</Label>
        <Select value={cladding.interior} onValueChange={v => onChange({ ...cladding, interior: v as CladdingConfig['interior'] })}>
          <SelectTrigger className="h-10 text-sm bg-muted mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="GYPS">Gypsum Board</SelectItem>
            <SelectItem value="PLYW">Plywood 4mm</SelectItem>
            <SelectItem value="FIBC">Fibre Cement</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-xs text-muted-foreground">Exterior Cladding</Label>
        <Select value={cladding.exterior} onValueChange={v => onChange({ ...cladding, exterior: v as CladdingConfig['exterior'] })}>
          <SelectTrigger className="h-10 text-sm bg-muted mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="EIFS">EIFS Panel</SelectItem>
            <SelectItem value="WBRD">Weatherboard</SelectItem>
            <SelectItem value="MTLC">Metal Cladding</SelectItem>
            <SelectItem value="RNDP">Render Panel</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

/* ---- Desktop-only sections (unchanged) ---- */

function SectionHeader({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} aria-expanded={open} className="flex items-center gap-2 w-full text-left text-[11px] font-bold text-foreground/85 mb-2 py-0.5 group transition-colors uppercase tracking-[0.1em]">
      <span className={`transition-transform duration-150 ${open ? 'rotate-0' : '-rotate-90'}`}>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
      </span>
      {title}
    </button>
  );
}

function ProjectSection({ state, onChange }: LeftPanelProps) {
  const [open, setOpen] = useState(true);
  useRevealField(f => { if (f.startsWith('project.')) setOpen(true); });
  const set = (k: string, v: string) => onChange({ project: { ...state.project, [k]: v } });
  const fields = [
    { key: 'name', label: 'Project Name' },
    { key: 'location', label: 'Location' },
    { key: 'client', label: 'Client' },
    { key: 'contractor', label: 'Contractor' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'referenceNo', label: 'Reference No' },
  ];
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="Project Details" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="grid grid-cols-2 gap-2">
          {fields.map(f => (
            <div key={f.key} className={f.key === 'name' ? 'col-span-2' : ''}>
              <Label className="text-xs text-muted-foreground">{f.label}</Label>
              <Input data-field={`project.${f.key}`} type={f.type || 'text'} value={(state.project as unknown as Record<string, string>)[f.key]}
                onChange={e => set(f.key, e.target.value)} className="h-8 text-xs bg-muted border-border" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CostToggleSection({ toggles, onChange }: { toggles: CostToggles; onChange: (t: CostToggles) => void }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="Cost Toggles" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="space-y-3">
          <div className="space-y-2">
            <ToggleRow label="Labour" checked={toggles.labour} onCheck={v => onChange({ ...toggles, labour: v })} />
            {toggles.labour && (
              <div className="flex items-center gap-2 ml-6">
                <Label className="text-xs text-muted-foreground">Rate %</Label>
                <Input type="number" value={toggles.labourRate} onChange={e => onChange({ ...toggles, labourRate: parseFloat(e.target.value) || 0 })} className="h-7 w-16 text-xs bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Remote Morobe: 30–45%</span>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <ToggleRow label="Freight" checked={toggles.freight} onCheck={v => onChange({ ...toggles, freight: v })} />
            {toggles.freight && (
              <div className="flex items-center gap-2 ml-6">
                <Label className="text-xs text-muted-foreground">Rate %</Label>
                <Input type="number" value={toggles.freightRate} onChange={e => onChange({ ...toggles, freightRate: parseFloat(e.target.value) || 0 })} className="h-7 w-16 text-xs bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Remote Morobe: 12–20%</span>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <ToggleRow label="Contingency" checked={!!toggles.contingency} onCheck={v => onChange({ ...toggles, contingency: v, contingencyRate: toggles.contingencyRate ?? 7 })} />
            {toggles.contingency && (
              <div className="flex items-center gap-2 ml-6">
                <Label className="text-xs text-muted-foreground">Rate %</Label>
                <Input type="number" value={toggles.contingencyRate ?? 7} onChange={e => onChange({ ...toggles, contingencyRate: parseFloat(e.target.value) || 0 })} className="h-7 w-16 text-xs bg-muted font-mono" /><span className="text-[10px] text-muted-foreground">Typical: 5–10%</span>
              </div>
            )}
          </div>
          <ToggleRow label="Wall Linings" checked={toggles.wallLinings} onCheck={v => onChange({ ...toggles, wallLinings: v })} />
          <ToggleRow label="Roofing" checked={toggles.roofing} onCheck={v => onChange({ ...toggles, roofing: v })} />
        </div>
      )}
    </div>
  );
}

function ToggleRow({ label, checked, onCheck }: { label: string; checked: boolean; onCheck: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-foreground">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheck} />
    </div>
  );
}

function DimensionsSection({ dims, onChange }: { dims: Dimensions; onChange: (d: Dimensions) => void }) {
  const [open, setOpen] = useState(true);
  const set = (k: keyof Dimensions, v: number) => onChange({ ...dims, [k]: v });
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="Dimensions" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="space-y-2">
          <div className="flex gap-1 mb-2">
            <button aria-pressed={dims.mode === 'simple'} className={`text-xs px-3 py-1 rounded-md font-medium transition-colors ${dims.mode === 'simple' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`} onClick={() => onChange({ ...dims, mode: 'simple' })}>Simple</button>
            <button aria-pressed={dims.mode === 'detailed'} className={`text-xs px-3 py-1 rounded-md font-medium transition-colors ${dims.mode === 'detailed' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`} onClick={() => onChange({ ...dims, mode: 'detailed' })}>Detailed</button>
          </div>
          {dims.mode === 'simple' ? (
            <div className="grid grid-cols-2 gap-2">
              {[{ k: 'length', l: 'Length (m)' }, { k: 'width', l: 'Width (m)' }, { k: 'height', l: 'Height (m)' }, { k: 'partitionLM', l: 'Partition LM' }].map(f => (
                <div key={f.k}>
                  <Label className="text-xs text-muted-foreground">{f.l}</Label>
                  <Input type="number" step="0.01" value={(dims as unknown as Record<string, number>)[f.k]}
                    onChange={e => set(f.k as keyof Dimensions, parseFloat(e.target.value) || 0)} className="h-8 text-xs bg-muted border-border font-mono" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {dims.walls.map((w, i) => (
                <div key={w.id} className="flex gap-1 items-center">
                  <Input value={w.label} className="h-7 text-xs flex-1 bg-muted min-w-0" onChange={e => { const walls = [...dims.walls]; walls[i] = { ...w, label: e.target.value }; onChange({ ...dims, walls }); }} />
                  <Input type="number" value={w.length} className="h-7 text-xs w-16 bg-muted font-mono" onChange={e => { const walls = [...dims.walls]; walls[i] = { ...w, length: parseFloat(e.target.value) || 0 }; onChange({ ...dims, walls }); }} />
                  <button onClick={() => onChange({ ...dims, walls: dims.walls.filter((_, j) => j !== i) })} className="text-destructive" aria-label={`Delete ${w.label}`}><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={() => onChange({ ...dims, walls: [...dims.walls, { id: `w${Date.now()}`, label: `Wall ${dims.walls.length + 1}`, length: 3, height: dims.height }] })}>
                <Plus className="w-3 h-3" /> Add Wall
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OpeningsSection({ openings, onChange }: { openings: Opening[]; onChange: (o: Opening[]) => void }) {
  const [open, setOpen] = useState(true);
  const add = (type: 'door' | 'window') => onChange([...openings, { id: `o${Date.now()}`, type, label: type === 'door' ? 'New Door' : 'New Window', width: type === 'door' ? 0.82 : 1.2, height: type === 'door' ? 2.04 : 0.9, qty: 1 }]);
  const update = (i: number, partial: Partial<Opening>) => { const next = [...openings]; next[i] = { ...next[i], ...partial }; onChange(next); };
  const remove = (i: number) => onChange(openings.filter((_, j) => j !== i));

  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="Openings (Doors & Windows)" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="space-y-2">
          {openings.map((o, i) => (
            <div key={o.id} className="flex gap-1 items-center text-xs">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${o.type === 'door' ? 'bg-chart-2' : 'bg-chart-1'}`} />
              <Input value={o.label} className="h-7 text-xs flex-1 bg-muted min-w-0" onChange={e => update(i, { label: e.target.value })} />
              <Input type="number" step="0.01" value={o.width} className="h-7 text-xs w-14 bg-muted font-mono" onChange={e => update(i, { width: parseFloat(e.target.value) || 0 })} />
              <span className="text-muted-foreground">×</span>
              <Input type="number" step="0.01" value={o.height} className="h-7 text-xs w-14 bg-muted font-mono" onChange={e => update(i, { height: parseFloat(e.target.value) || 0 })} />
              <Input type="number" value={o.qty} className="h-7 text-xs w-10 bg-muted font-mono" onChange={e => update(i, { qty: parseInt(e.target.value) || 0 })} />
              <button onClick={() => remove(i)} className="text-destructive shrink-0" aria-label={`Delete ${o.label}`}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={() => add('door')}><Plus className="w-3 h-3" /> Door</Button>
            <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={() => add('window')}><Plus className="w-3 h-3" /> Window</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function CladdingSection({ cladding, onChange }: { cladding: CladdingConfig; onChange: (c: CladdingConfig) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="Cladding" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="space-y-2">
          <div>
            <Label className="text-xs text-muted-foreground">Interior Lining</Label>
            <Select value={cladding.interior} onValueChange={v => onChange({ ...cladding, interior: v as CladdingConfig['interior'] })}>
              <SelectTrigger className="h-8 text-xs bg-muted"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="GYPS">Gypsum Board</SelectItem>
                <SelectItem value="PLYW">Plywood 4mm</SelectItem>
                <SelectItem value="FIBC">Fibre Cement</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Exterior Cladding</Label>
            <Select value={cladding.exterior} onValueChange={v => onChange({ ...cladding, exterior: v as CladdingConfig['exterior'] })}>
              <SelectTrigger className="h-8 text-xs bg-muted"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="EIFS">EIFS Panel</SelectItem>
                <SelectItem value="WBRD">Weatherboard</SelectItem>
                <SelectItem value="MTLC">Metal Cladding</SelectItem>
                <SelectItem value="RNDP">Render Panel</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}

function QuoteRefSection({ state, onChange }: LeftPanelProps) {
  const [open, setOpen] = useState(false);

  const addRef = () => {
    onChange({ quoteReferences: [...state.quoteReferences, { id: `qr_${Date.now()}`, text: '' }] });
  };

  const updateRef = (id: string, text: string) => {
    onChange({ quoteReferences: state.quoteReferences.map(r => r.id === id ? { ...r, text } : r) });
  };

  const removeRef = (id: string) => {
    onChange({ quoteReferences: state.quoteReferences.filter(r => r.id !== id) });
  };

  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <div className="flex items-center justify-between mb-2">
        <SectionHeader title="Quote References" open={open} onToggle={() => setOpen(!open)} />
        <Switch checked={state.showQuoteReferences} onCheckedChange={v => onChange({ showQuoteReferences: v })} className="scale-90" />
      </div>
      {open && state.showQuoteReferences && (
        <div className="space-y-2">
          <p className="text-[10px] text-muted-foreground">Add supplier quote references that clients can cross-check.</p>
          {state.quoteReferences.map(ref => (
            <div key={ref.id} className="flex gap-1 items-center">
              <Input value={ref.text} onChange={e => updateRef(ref.id, e.target.value)} placeholder="e.g. SVS Hardware Quote #QT-2024-0891" className="h-7 text-xs flex-1 bg-muted" />
              <button onClick={() => removeRef(ref.id)} className="text-destructive shrink-0" aria-label="Delete reference"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={addRef}>
            <Plus className="w-3 h-3" /> Add Reference
          </Button>
        </div>
      )}
    </div>
  );
}

function DDTSection({ state }: { state: AppState }) {
  const [open, setOpen] = useState(false);
  const ddt = computeDDT(state);
  const row = (label: string, val: number) => (
    <div className="flex justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono">{val.toFixed(2)} m²</span>
    </div>
  );
  return (
    <div className="bg-card rounded-lg border border-border/60 p-3">
      <SectionHeader title="DDT Summary" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div className="space-y-1">
          {row('Gross Wall Area', ddt.grossWallArea)}
          {row('Door Deductions', ddt.doorDeductions)}
          {row('Window Deductions', ddt.windowDeductions)}
          {row('Framing DDT', ddt.framingDeductions)}
          <div className="border-t border-border pt-1 mt-1">
            {row('Net Wall Area', ddt.netWallArea)}
            {row('Ext Cladding Area', ddt.extCladdingArea)}
            {row('Int Lining Area', ddt.intLiningArea)}
          </div>
        </div>
      )}
    </div>
  );
}
