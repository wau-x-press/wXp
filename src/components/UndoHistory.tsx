import { useState } from 'react';
import { ChevronDown, Undo2, Redo2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { timeAgo } from '../lib/historyLabel';

export interface UndoStep { label?: string; at?: number; }

function StepList({ steps, index, onJump, limit }: { steps: UndoStep[]; index: number; onJump: (i: number) => void; limit?: number }) {
  const rows = steps.map((s, i) => ({ s, i })).reverse().slice(0, limit ?? steps.length);
  return (
    <div className="py-1">
      {rows.map(({ s, i }) => {
        const current = i === index; const future = i > index;
        return (
          <button key={i} onClick={() => onJump(i)} disabled={current}
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors ${current ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-muted'} ${future ? 'opacity-45' : ''}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${current ? 'bg-primary' : future ? 'border border-muted-foreground' : 'bg-muted-foreground/60'}`} />
            <span className={`flex-1 truncate ${future ? 'line-through decoration-muted-foreground/40' : ''}`}>{i === 0 ? 'Start of session' : s.label || 'Change'}</span>
            <span className="text-[10px] text-muted-foreground shrink-0">{current ? 'now' : timeAgo(s.at)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Undo / Redo buttons with a ▾ list of recent changes — click any to jump there. */
export function UndoHistoryButtons({ steps, index, onUndo, onRedo, onJump, compact }: {
  steps: UndoStep[]; index: number; onUndo: () => void; onRedo: () => void; onJump: (i: number) => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const size = compact ? 'h-9 w-9' : 'h-7 w-7';
  const icon = compact ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const btn = `${size} flex items-center justify-center rounded-md hover:bg-accent/50 disabled:opacity-35 disabled:pointer-events-none transition-colors`;
  return (
    <div className="flex items-center">
      <button className={btn} onClick={onUndo} disabled={index <= 0} aria-label="Undo" title={index > 0 ? `Undo: ${steps[index]?.label || ''}` : 'Undo'}><Undo2 className={icon} /></button>
      <button className={btn} onClick={onRedo} disabled={index >= steps.length - 1} aria-label="Redo" title={index < steps.length - 1 ? `Redo: ${steps[index + 1]?.label || ''}` : 'Redo'}><Redo2 className={icon} /></button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className={`${compact ? 'h-9 w-6' : 'h-7 w-5'} flex items-center justify-center rounded-md hover:bg-accent/50`} aria-label="Undo history"><ChevronDown className="w-3 h-3" /></button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-0">
          <div className="px-3 py-2 border-b border-border text-[11px] font-semibold text-muted-foreground">Recent changes — click to jump back</div>
          <div className="max-h-80 overflow-y-auto">
            <StepList steps={steps} index={index} onJump={i => { onJump(i); }} limit={25} />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

