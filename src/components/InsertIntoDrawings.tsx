import { useState } from 'react';
import { Layers, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppState, DraftSketch, DrawingEntry, SketchSheetSettings } from '../types';
import { defaultAsDrawing, includedSketches, perSheet, sketchSetDrawings, sketchSheetSettings } from '../lib/sketchDrawings';

const STATUSES: DrawingEntry['status'][] = ['Draft', 'Preliminary', 'For Approval', 'For Construction', 'As Built', 'Final'];

/** v3.77 — per-sketch switch: put this view on the combined 3D drawing sheet. */
export default function InsertIntoDrawings({ sketch, appState, onChange, onSheetChange, className = '' }: {
  sketch: DraftSketch; appState: AppState; onChange: (p: Partial<DraftSketch>) => void;
  /** When given, a settings button for the shared sheet is shown next to the switch */
  onSheetChange?: (s: SketchSheetSettings) => void; className?: string;
}) {
  const a = sketch.asDrawing;
  const on = !!a?.enabled;
  const toggle = (v: boolean) => onChange({ asDrawing: a ? { ...a, enabled: v } : { ...defaultAsDrawing(appState, sketch), enabled: v } });
  const pos = includedSketches(appState).findIndex(s => s.id === sketch.id);

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Switch id={`ins-${sketch.id}`} checked={on} onCheckedChange={toggle} />
      <Label htmlFor={`ins-${sketch.id}`} className="text-xs cursor-pointer flex items-center gap-1">
        <Layers className="w-3 h-3" /> Insert into Drawings
        {on && pos >= 0 && <span className="text-muted-foreground font-normal">· view {pos + 1}</span>}
      </Label>
      {on && onSheetChange && <SketchSheetButton appState={appState} onSheetChange={onSheetChange} className="ml-auto" />}
    </div>
  );
}

/** Shared title block + layout settings for the combined 3D drawing sheet(s). */
export function SketchSheetButton({ appState, onSheetChange, className = '' }: {
  appState: AppState; onSheetChange: (s: SketchSheetSettings) => void; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const s = sketchSheetSettings(appState);
  const set = (p: Partial<SketchSheetSettings>) => onSheetChange({ ...s, ...p });
  const count = includedSketches(appState).length;
  const sheets = sketchSetDrawings(appState).length;
  const auto = perSheet({ ...s, perPage: 0 }, s.paperSize || appState.paperSize);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={`h-7 px-2 gap-1 text-xs ${className}`}>
          <Settings2 className="w-3 h-3" /> Drawing sheet <span className="font-mono">{s.number || 'No no.'}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[310px] p-3 space-y-2.5 z-[90]">
        <div>
          <p className="text-sm font-semibold">3D drawing sheet</p>
          <p className="text-[11px] text-muted-foreground">
            {count ? `${count} view${count > 1 ? 's' : ''} on ${sheets} sheet${sheets > 1 ? 's' : ''}, one title block.` : 'Switch on "Insert into Drawings" on the sketches you want.'} The 3D review pages stay as they are.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="No."><Input value={s.number} onChange={e => set({ number: e.target.value })} className="h-8 text-xs font-mono" /></Field>
          <Field label="Rev"><Input value={s.revision} onChange={e => set({ revision: e.target.value })} className="h-8 text-xs font-mono" /></Field>
          <Field label="Scale"><Input value={s.scale} onChange={e => set({ scale: e.target.value })} className="h-8 text-xs font-mono" /></Field>
        </div>
        {!s.number.trim() && <p className="text-[11px] text-destructive">Give the sheet a drawing number.</p>}
        <Field label="Sheet title"><Input value={s.title} onChange={e => set({ title: e.target.value })} className="h-8 text-xs" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Status">
            <Select value={s.status} onValueChange={v => set({ status: v as DrawingEntry['status'] })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[95]">{STATUSES.map(x => <SelectItem key={x} value={x} className="text-xs">{x}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Date"><Input type="date" value={s.date} onChange={e => set({ date: e.target.value })} className="h-8 text-xs" /></Field>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Paper">
            <Select value={s.paperSize || 'pkg'} onValueChange={v => set({ paperSize: v === 'pkg' ? undefined : (v as 'A4' | 'A3') })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[95]">
                <SelectItem value="pkg" className="text-xs">Package</SelectItem>
                <SelectItem value="A4" className="text-xs">A4</SelectItem>
                <SelectItem value="A3" className="text-xs">A3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Orientation">
            <Select value={s.orientation || 'pkg'} onValueChange={v => set({ orientation: v === 'pkg' ? undefined : (v as 'landscape' | 'portrait') })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[95]">
                <SelectItem value="pkg" className="text-xs">Package</SelectItem>
                <SelectItem value="landscape" className="text-xs">Landscape</SelectItem>
                <SelectItem value="portrait" className="text-xs">Portrait</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Per sheet">
            <Select value={String(s.perPage || 0)} onValueChange={v => set({ perPage: Number(v) })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent className="z-[95]">
                <SelectItem value="0" className="text-xs">Auto ({auto})</SelectItem>
                {[1, 2, 3, 4, 6, 8, 9, 12].map(n => <SelectItem key={n} value={String(n)} className="text-xs">Max {n}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <p className="text-[11px] text-muted-foreground">Views are laid out to fit the paper. With more views than fit, they're split evenly over extra sheets (e.g. {s.number || 'A05'}-1, -2). Use <b>Adjust</b> in Drawings to move or zoom the whole group.</p>
      </PopoverContent>
    </Popover>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</Label>{children}</div>;
}
