/**
 * WindowFrame (v5.8) — an FL Studio-style window: a slim title bar with minimise (to the dock
 * bar), maximise / restore (fills the app) and close. Double-click the title bar to maximise or
 * restore. The layout lives in src/lib/windows.ts (per device, never in a save file).
 */
import { ReactNode } from 'react';
import { Minus, Maximize2, Minimize2, X } from 'lucide-react';
import type { WinId } from '@/lib/windows';

export function WindowFrame({ id, title, icon, right, children, maximised, onMinimise, onToggleMax, onClose, className = '', style, tour }: {
  id: WinId; title: ReactNode; icon?: ReactNode; right?: ReactNode; children: ReactNode;
  maximised: boolean; onMinimise: () => void; onToggleMax?: () => void; onClose?: () => void;
  className?: string; style?: React.CSSProperties;
  /** data-tour mark for the whole window */
  tour?: string;
}) {
  const name = typeof title === 'string' ? title : id;
  const btn = 'w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground shrink-0';
  return (
    <section data-window={id} data-maximised={maximised ? '1' : '0'} data-tour={tour} style={style}
      className={`min-w-0 overflow-hidden flex flex-col bg-card/15 ${className}`}>
      <div data-tour={`win-bar-${id}`} onDoubleClick={e => { if (onToggleMax && !(e.target as HTMLElement).closest('button,input,select,a')) onToggleMax(); }}
        className="h-8 shrink-0 flex items-center gap-1.5 pl-3 pr-1 border-b border-border/50 bg-card/60 panel-header select-none"
        title={onToggleMax ? 'Double-click to maximise or restore' : undefined}>
        {icon && <span className="text-primary shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5">{icon}</span>}
        <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground truncate min-w-0 flex-1">{title}</span>
        {right}
        <button type="button" className={btn} onClick={onMinimise} data-tour="win-min" title="Minimise to the dock bar" aria-label={`Minimise ${name}`}>
          <Minus className="w-3.5 h-3.5" />
        </button>
        {onToggleMax && (
          <button type="button" className={btn} onClick={onToggleMax} data-tour="win-max"
            title={maximised ? 'Restore (put the other windows back)' : 'Maximise (fill the app)'} aria-label={`${maximised ? 'Restore' : 'Maximise'} ${name}`}>
            {maximised ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        )}
        {onClose && (
          <button type="button" className={`${btn} hover:!bg-destructive/15 hover:!text-destructive`} onClick={onClose} data-tour="win-close" title="Close (reopen it from the dock bar)" aria-label={`Close ${name}`}>
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</div>
    </section>
  );
}
