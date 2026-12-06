import { kv } from '@/platform/kv';
import { useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import { useViewport } from '../lib/useViewport';

export const RESET_LAYOUT_EVENT = 'wxp:reset-layout';
const DEFAULT_W = 300;
const MIN_W = 200;
const MAX_W = 640;

/** Width (px) of each build-version column group — remembered per device size */
export function useBuildColWidth() {
  const vp = useViewport();
  const read = () => {
    let v = DEFAULT_W; try { v = Number(kv.getItem(`wxp_panel_buildw_${vp}`) || DEFAULT_W); } catch { /* ignore */ }
    return Number.isFinite(v) && v >= MIN_W ? v : DEFAULT_W;
  };
  const [width, setWidth] = useState(read);
  useEffect(() => { setWidth(read()); }, [vp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => setWidth(DEFAULT_W);
    window.addEventListener(RESET_LAYOUT_EVENT, h);
    return () => window.removeEventListener(RESET_LAYOUT_EVENT, h);
  }, []);
  useEffect(() => { try { kv.setItem(`wxp_panel_buildw_${vp}`, String(width)); } catch { /* ignore */ } }, [width, vp]);
  return [width, setWidth] as const;
}

/** Wide raised grab bar on the left edge of a build column header — drag to resize, double-click to reset */
export default function BuildSplitter({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [active, setActive] = useState(false);
  return (
    <div
      role="separator" aria-orientation="vertical" aria-label="Resize build columns" title="Drag to resize · double-click to reset"
      className={`wxp-splitter absolute -left-[7px] top-0 bottom-0 w-3 z-20 ${active ? 'is-active' : ''}`}
      onPointerDown={e => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width }; setActive(true); }}
      onPointerMove={e => { if (!start.current) return; const d = start.current.x - e.clientX; onChange(Math.max(MIN_W, Math.min(MAX_W, start.current.w + d))); }}
      onPointerUp={() => { start.current = null; setActive(false); }}
      onPointerCancel={() => { start.current = null; setActive(false); }}
      onDoubleClick={() => onChange(DEFAULT_W)}
    >
      <GripVertical className="w-3 h-3 pointer-events-none" />
    </div>
  );
}
