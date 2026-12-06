import { Minus, Plus } from 'lucide-react';
import { useAppZoom, zoomIn, zoomOut, zoomReset, ZOOM_MIN, ZOOM_MAX } from '../lib/useViewport';

/** Whole-app zoom: − / % / + (click % to reset). Ctrl/Cmd +, −, 0 also work. */
export default function ZoomControl() {
  const z = useAppZoom();
  const btn = 'h-7 w-6 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-40 transition-colors';
  return (
    <div className="flex items-center rounded-md border border-border/70 bg-background/40 overflow-hidden shrink-0" role="group" aria-label="Interface zoom">
      <button className={btn} onClick={zoomOut} disabled={z <= ZOOM_MIN + 0.001} aria-label="Zoom out (Ctrl −)" title="Zoom out (Ctrl −)">
        <Minus className="w-3 h-3" />
      </button>
      <button onClick={zoomReset} className="h-7 px-1.5 text-[11px] font-semibold tabular-nums text-foreground hover:bg-accent min-w-[42px]" aria-label="Reset zoom (Ctrl 0)" title="Reset zoom (Ctrl 0)">
        {Math.round(z * 100)}%
      </button>
      <button className={btn} onClick={zoomIn} disabled={z >= ZOOM_MAX - 0.001} aria-label="Zoom in (Ctrl +)" title="Zoom in (Ctrl +)">
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}
