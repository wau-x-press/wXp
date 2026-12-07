import { useState } from 'react';
import { RotateCcw, Info, Scissors } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppState, EstimateItem, TIMBER_SIZES, TIMBER_LENGTHS } from '../types';
import { buildCutList, CutPiece, CUT_LIST_NOTE, CUT_LIST_TITLE, displayTimberSize, SCHEDULE_NOTE, timberGroups, timberLengthOf } from '../lib/timberCut';
import SearchableDropdown from './SearchableDropdown';
import { EditableCell, EditableNumber } from './EditableCell';
import MobileEditDialog from './MobileEditDialog';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
}

type TimberUpdate = Partial<{ enabled: boolean; size: string; timberLength: string; qty: number; description: string }>;

export default function TimberTab({ state, onChange }: Props) {
  const isMobile = state.viewMode === 'mobile';
  const [editingItem, setEditingItem] = useState<EstimateItem | null>(null);
  const groups = timberGroups(state, true);
  const cutPieces = buildCutList(state);

  const updateTimberItem = (itemId: string, updates: TimberUpdate) => {
    const newCategories = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => {
        if (it.id !== itemId) return it;
        const newOverrides = { ...it.overrides };
        if ('size' in updates) newOverrides.size = updates.size;
        if ('timberLength' in updates) newOverrides.timberLength = updates.timberLength;
        if ('qty' in updates) newOverrides.qty = updates.qty;
        if ('description' in updates) newOverrides.description = updates.description;
        return { ...it, ...updates, overrides: newOverrides };
      }),
    }));
    onChange({ categories: newCategories });
  };

  const setCut = (key: string, qty: number | undefined) => {
    const next = { ...(state.timberCutOverrides || {}) };
    if (qty === undefined) delete next[key]; else next[key] = qty;
    onChange({ timberCutOverrides: next });
  };

  const edit = (u: TimberUpdate) => {
    if (!editingItem) return;
    updateTimberItem(editingItem.id, u);
    setEditingItem({ ...editingItem, ...u, overrides: { ...editingItem.overrides, ...u } as EstimateItem['overrides'] });
  };

  return (
    <div className="flex-1 overflow-auto p-3 md:p-4">
      <SectionHead step="1" title="Timber Schedule" note={SCHEDULE_NOTE} icon={<Info className="h-3.5 w-3.5" />} tour="timber-schedule" />

      {groups.length === 0 && (
        <p className="text-center text-muted-foreground py-8 text-sm" data-tour="timber-rows">
          No timber items in the estimate yet. Add timber rows (studs, plates, rafters, battens…) on the Estimate tab and they appear here.
        </p>
      )}

      {groups.map(g => (
        <div key={g.id} className="mb-4" data-tour="timber-rows">
          <h4 className="text-xs font-semibold text-primary uppercase tracking-wide mb-2">{g.label}</h4>
          <div className="space-y-1">
            {g.items.map(item => isMobile ? (
              <Button key={item.id} type="button" variant="ghost" onClick={() => setEditingItem(item)}
                className={`h-auto w-full justify-start gap-2 px-2 py-1.5 text-[11px] font-normal border-b border-border/30 rounded-none ${!item.enabled ? 'opacity-40' : ''}`}>
                <span className="flex-1 min-w-0 truncate text-left">{item.description}</span>
                <span className="w-16 text-center shrink-0 text-muted-foreground font-mono text-[10px]">{displayTimberSize(item.size)}</span>
                <span className="w-12 text-center shrink-0 text-muted-foreground font-mono text-[10px]">{timberLengthOf(item)}</span>
                <span className="w-10 text-right shrink-0 font-mono font-bold text-[10px]">{item.qty}</span>
              </Button>
            ) : (
              <TimberRow key={item.id} item={item} onUpdate={u => updateTimberItem(item.id, u)} />
            ))}
          </div>
        </div>
      ))}

      {cutPieces.length > 0 && (
        <div className="mt-6 border-t-2 border-primary/40 pt-4" data-tour="timber-cut-list">
          <SectionHead step="2" title={CUT_LIST_TITLE} note={CUT_LIST_NOTE} icon={<Scissors className="h-3.5 w-3.5" />} strong />
          <CutTable pieces={cutPieces} onSet={setCut} />
        </div>
      )}

      <div className="mt-6 text-center text-[10px] text-muted-foreground italic">
        Sourced from the Bill of Quantities — {state.project.name || 'Untitled Project'}
      </div>

      {editingItem && (
        <MobileEditDialog open onOpenChange={v => { if (!v) setEditingItem(null); }} title={editingItem.description}>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Include</span>
              <Switch checked={editingItem.enabled} onCheckedChange={v => edit({ enabled: v })} className="scale-90" />
            </div>
            <Field label="Description"><Input value={editingItem.description} onChange={e => edit({ description: e.target.value })} /></Field>
            <Field label="Size">
              <SearchableDropdown value={displayTimberSize(editingItem.size)} options={TIMBER_SIZES} onChange={v => edit({ size: v })} width="w-full" />
            </Field>
            <Field label="Length">
              <SearchableDropdown value={timberLengthOf(editingItem)} options={TIMBER_LENGTHS} onChange={v => edit({ timberLength: v })} width="w-full" />
            </Field>
            <Field label="Quantity">
              <Input type="number" inputMode="decimal" value={editingItem.qty} className="font-mono"
                onChange={e => edit({ qty: Math.max(0, parseFloat(e.target.value) || 0) })} />
            </Field>
          </div>
        </MobileEditDialog>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[10px] text-muted-foreground uppercase block mb-1">{label}</label>
      {children}
    </div>
  );
}

function SectionHead({ step, title, note, icon, strong, tour }: { step: string; title: string; note: string; icon: React.ReactNode; strong?: boolean; tour?: string }) {
  return (
    <div data-tour={tour} className={`mb-3 rounded-lg border px-3 py-2 ${strong ? 'border-primary/50 bg-primary/10' : 'border-border bg-muted/40'}`}>
      <div className="flex items-center gap-2">
        <Badge variant={strong ? 'default' : 'secondary'} className="h-5 px-1.5 text-[10px]">{step}</Badge>
        <span className={`font-semibold ${strong ? 'text-sm text-foreground' : 'text-xs text-muted-foreground uppercase tracking-wide'}`}>{title}</span>
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-[11px] text-muted-foreground">{icon}<span>{note}</span></p>
    </div>
  );
}

function CutTable({ pieces, onSet }: { pieces: CutPiece[]; onSet: (key: string, qty: number | undefined) => void }) {
  const total = pieces.reduce((s, p) => s + p.qty, 0);
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground border-b border-border">
            <th className="py-2 px-3 text-left w-1/2">Component</th>
            <th className="py-2 px-3 text-left">Size (mm)</th>
            <th className="py-2 px-3 text-left">Inches</th>
            <th className="py-2 px-3 text-left">Length</th>
            <th className="py-2 px-3 text-right">Pieces</th>
          </tr>
        </thead>
        <tbody>
          {pieces.map(p => (
            <tr key={p.key} className="border-b border-border/50 hover:bg-accent/30">
              <td className="py-1.5 px-3">{p.usedFor}</td>
              <td className="py-1.5 px-3 font-medium">{p.size}</td>
              <td className="py-1.5 px-3 text-muted-foreground">{p.imperial}</td>
              <td className="py-1.5 px-3 text-muted-foreground font-mono">{p.length}</td>
              <td className="py-1.5 px-3 text-right">
                <div className="flex items-center justify-end gap-1.5">
                  {p.edited && (
                    <Button variant="ghost" size="sm" className="h-5 px-1 text-[10px] text-warning"
                      title={`Changed by hand — schedule adds up to ${p.calcQty}. Click to reset.`} onClick={() => onSet(p.key, undefined)}>
                      <RotateCcw className="h-3 w-3 mr-0.5" />{p.calcQty}
                    </Button>
                  )}
                  <EditableNumber value={p.qty} onChange={v => onSet(p.key, v)} />
                </div>
              </td>
            </tr>
          ))}
          <tr className="bg-muted/40 font-semibold">
            <td className="py-2 px-3" colSpan={4}>Total pieces</td>
            <td className="py-2 px-3 text-right font-mono">{total}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function TimberRow({ item, onUpdate }: { item: EstimateItem; onUpdate: (u: TimberUpdate) => void }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 bg-muted rounded-lg px-3 py-2 ${!item.enabled ? 'opacity-40' : ''}`}>
      <Switch checked={item.enabled} onCheckedChange={v => onUpdate({ enabled: v })} className="scale-75 shrink-0" />
      <div className="flex-1 min-w-[100px]">
        <EditableCell value={item.description} onChange={v => onUpdate({ description: v })} className="text-xs font-medium" />
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground w-[180px]">
        <span className="text-[10px] uppercase tracking-wider w-8">Size</span>
        <SearchableDropdown value={displayTimberSize(item.size)} options={TIMBER_SIZES} onChange={v => onUpdate({ size: v })} width="w-[140px]" />
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground w-[150px]">
        <span className="text-[10px] uppercase tracking-wider w-10">Length</span>
        <SearchableDropdown value={timberLengthOf(item)} options={TIMBER_LENGTHS} onChange={v => onUpdate({ timberLength: v })} width="w-[100px]" />
      </div>
      <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground w-[90px]">
        <EditableNumber value={item.qty} onChange={v => onUpdate({ qty: v })} />
        <span>pcs</span>
      </div>
    </div>
  );
}
