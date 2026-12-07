/**
 * FoldPanel (v5.6) — an FL Studio-style panel with a title bar. Click the bar (or the − / + button)
 * to fold it down to just its title, click again to open it. Folding is remembered on this device.
 */
import { ReactNode } from 'react';
import { ChevronDown, ChevronRight, Minus, Plus } from 'lucide-react';
import { usePanelFold } from '@/lib/panelFold';

export function FoldPanel({ id, title, hint, foldedByDefault = false, right, children, className = '', tour }: {
  id: string; title: ReactNode; hint?: ReactNode; foldedByDefault?: boolean; right?: ReactNode; children: ReactNode; className?: string;
  /** v5.7: data-tour mark so Page Help tours can point at this panel */
  tour?: string;
}) {
  const [folded, setFolded] = usePanelFold(id, foldedByDefault);
  return (
    <section className={`rounded-lg border border-border/70 bg-card/30 overflow-hidden ${className}`} data-panel={id} data-folded={folded ? '1' : '0'} data-tour={tour}>
      <div className="flex items-center gap-2 px-3 h-10 bg-muted/30 border-b border-border/50">
        <button type="button" onClick={() => setFolded(!folded)} aria-expanded={!folded}
          className="flex items-center gap-2 min-w-0 flex-1 text-left h-full">
          {folded ? <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-primary shrink-0" />}
          <span className="text-sm font-semibold truncate">{title}</span>
          {hint && <span className="text-[11px] text-muted-foreground truncate hidden sm:inline">{hint}</span>}
        </button>
        {!folded && right}
        <button type="button" onClick={() => setFolded(!folded)} title={folded ? 'Open this panel' : 'Fold this panel away'} data-tour="fold-button"
          aria-label={folded ? `Open ${typeof title === 'string' ? title : 'panel'}` : `Fold ${typeof title === 'string' ? title : 'panel'}`}
          className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground shrink-0">
          {folded ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
        </button>
      </div>
      {!folded && <div className="p-3">{children}</div>}
    </section>
  );
}
