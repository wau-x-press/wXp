import { useState } from 'react';
import { ChevronDown, History, Undo2, Redo2, RotateCcw } from 'lucide-react';
import type { ChangeLogEntry } from '../types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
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
export function UndoHistoryButtons({ steps, index, onUndo, onRedo, onJump, onOpenPanel, compact }: {
  steps: UndoStep[]; index: number; onUndo: () => void; onRedo: () => void; onJump: (i: number) => void; onOpenPanel: () => void; compact?: boolean;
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
          <button onClick={() => { setOpen(false); onOpenPanel(); }} className="w-full flex items-center justify-center gap-1.5 h-8 border-t border-border text-xs text-primary hover:bg-muted">
            <History className="w-3.5 h-3.5" /> Open full history
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Side panel with the full, continuous change history — it travels with exports, Drive backups and saved projects. */
export function UndoHistoryPanel({ open, onOpenChange, log, onRestore }: {
  open: boolean; onOpenChange: (o: boolean) => void; log: ChangeLogEntry[]; onRestore: (id: string) => void;
}) {
  const rows = [...log].reverse();
  const people = new Set(log.map(e => e.by).filter(Boolean));
  let lastDay = '';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[320px] sm:w-[380px] p-0 flex flex-col">
        <SheetHeader className="px-4 pt-4 pb-3 border-b border-border">
          <SheetTitle className="text-sm flex items-center gap-2"><History className="w-4 h-4 text-primary" /> Change history</SheetTitle>
          <p className="text-[11px] text-muted-foreground">Every change to this project, newest first — kept in your backups and exports, so it carries on wherever the project is opened. Tap a step with a restore point to go back to it.</p>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto py-1">
          {rows.length === 0 && <p className="px-4 py-10 text-center text-xs text-muted-foreground">No changes yet. Edits you make will appear here.</p>}
          {rows.map((e, i) => {
            const day = new Date(e.at).toDateString();
            const header = day !== lastDay ? (lastDay = day, dayLabel(e.at)) : null;
            const current = i === 0;
            const canRestore = !!e.snapshot && !current;
            const body = (
              <>
                <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${current ? 'bg-primary' : 'bg-muted-foreground/60'}`} />
                <span className="flex-1 min-w-0">
                  <span className={`block text-xs leading-snug break-words ${current ? 'text-primary font-semibold' : 'text-foreground'}`}>{e.label}</span>
                  <span className="block text-[10px] text-muted-foreground mt-0.5">
                    {current ? 'Current' : timeAgo(e.at)}{e.by ? ` · ${e.by}` : ''}
                  </span>
                </span>
                {canRestore && <RotateCcw className="w-3 h-3 text-muted-foreground mt-1 shrink-0" aria-hidden="true" />}
              </>
            );
            return (
              <div key={e.id}>
                {header && <div className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{header}</div>}
                {canRestore ? (
                  <button onClick={() => onRestore(e.id)} title="Go back to this point"
                    className="w-full flex items-start gap-2 px-4 py-1.5 text-left hover:bg-muted transition-colors">{body}</button>
                ) : (
                  <div className={`flex items-start gap-2 px-4 py-1.5 ${current ? 'bg-primary/10' : ''}`}>{body}</div>
                )}
              </div>
            );
          })}
        </div>
        <div className="px-4 py-2 border-t border-border text-[10px] text-muted-foreground">
          {log.length} change{log.length === 1 ? '' : 's'}{people.size > 1 ? ` by ${people.size} people` : ''} · restore points kept for the latest steps
        </div>
      </SheetContent>
    </Sheet>
  );
}

function dayLabel(ts: number) {
  const d = new Date(ts); const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() !== t.getFullYear() ? 'numeric' : undefined });
}
