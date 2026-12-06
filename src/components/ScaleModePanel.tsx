import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SCALE_MODES, ScaleMode, parseSize } from '../lib/autoEstimate';

interface Props {
  mode: ScaleMode;
  detected: ScaleMode;
  onMode: (m: ScaleMode) => void;
  srcSize: string;
  tgtSize: string;
  srcMeasure: string;
  tgtMeasure: string;
  onSrcMeasure: (v: string) => void;
  onTgtMeasure: (v: string) => void;
  factor: string;
  onFactor: (v: string) => void;
}

const dimsText = (s: string) => {
  const p = parseSize(s);
  const parts = p.dims.map(d => `${+d.toFixed(2)}mm`);
  if (p.litres) parts.push(`${p.litres}L`);
  if (p.kg) parts.push(`${p.kg}kg`);
  return parts.length ? parts.join(' × ') : '—';
};

/** Smart scaling controls: mode, detected dimensions, editable measures and a manual factor. */
export default function ScaleModePanel(p: Props) {
  const mode = SCALE_MODES.find(m => m.id === p.mode)!;
  const s = parseFloat(p.srcMeasure), t = parseFloat(p.tgtMeasure), f = parseFloat(p.factor);
  const autoFactor = p.mode === 'count' ? 1 : s > 0 && t > 0 ? t / s : null;
  return (
    <div className="rounded-md border border-border bg-muted/20 p-2 space-y-2">
      <div className="flex items-center gap-2">
        <Label className="text-[11px] shrink-0">Scale by</Label>
        <Select value={p.mode} onValueChange={v => p.onMode(v as ScaleMode)}>
          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {SCALE_MODES.map(m => (
              <SelectItem key={m.id} value={m.id} className="text-xs">{m.label}{m.id === p.detected ? ' (detected)' : ''}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-[10px] text-muted-foreground">{mode.hint}</p>
      <div className="text-[10px] text-muted-foreground">Source: {dimsText(p.srcSize)} · Target: {dimsText(p.tgtSize)}</div>
      {p.mode !== 'count' && (
        <div className="grid grid-cols-2 gap-2">
          <div><Label className="text-[10px]">Source ({mode.unit})</Label>
            <Input type="number" className="h-7 text-xs mt-0.5" value={p.srcMeasure} onChange={e => p.onSrcMeasure(e.target.value)} /></div>
          <div><Label className="text-[10px]">Target ({mode.unit})</Label>
            <Input type="number" className="h-7 text-xs mt-0.5" value={p.tgtMeasure} onChange={e => p.onTgtMeasure(e.target.value)} /></div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Label className="text-[10px] shrink-0">Or base rate ×</Label>
        <Input type="number" step="0.01" className="h-7 w-20 text-xs" placeholder="factor" value={p.factor} onChange={e => p.onFactor(e.target.value)} />
        <span className="text-[10px] text-muted-foreground">
          {f > 0 ? `Using your factor ×${f}` : autoFactor !== null ? `Auto factor ×${+autoFactor.toFixed(4)}` : 'Enter sizes or a factor'}
        </span>
      </div>
    </div>
  );
}
