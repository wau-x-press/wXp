import { kv } from '@/platform/kv';
import { useEffect, useRef, useState } from 'react';
import { GripVertical, Lock, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useViewport } from '../lib/useViewport';

/**
 * v3.71 — resizable split between an editor and its preview.
 * The preview width (px) is remembered per split and per device size;
 * double-click the divider or the header's Reset layout (`wxp:reset-layout`) to restore the default.
 */
export function useSplitWidth(name: string, fallback: () => number) {
  const vp = useViewport();
  const key = `wxp_split_${name}_${vp}`;
  const read = () => { const v = Number(kv.getItem(key)); return v > 0 ? v : null; };
  const [width, setWidth] = useState<number | null>(read);
  useEffect(() => { setWidth(read()); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => { kv.removeItem(key); setWidth(null); };
    window.addEventListener('wxp:reset-layout', h);
    return () => window.removeEventListener('wxp:reset-layout', h);
  }, [key]);
  const set = (w: number | null) => { setWidth(w); if (w == null) kv.removeItem(key); else kv.setItem(key, String(Math.round(w))); };
  return { width: width ?? fallback(), isDefault: width == null, setWidth: set };
}

/**
 * Split lock — when locked, the preview stays on the sheet / position you chose
 * (it no longer jumps when you switch tabs or focus another section) but keeps updating live.
 * Remembered per split in localStorage.
 */
export function useSplitLock(name: string) {
  const key = `wxp_split_lock_${name}`;
  const [locked, setLocked] = useState(() => kv.getItem(key) === '1');
  const toggle = () => setLocked(v => { const n = !v; kv.setItem(key, n ? '1' : '0'); return n; });
  return { locked, toggle };
}

export function SplitLockButton({ locked, onToggle, className = '' }: { locked: boolean; onToggle: () => void; className?: string }) {
  return (
    <Button type="button" variant={locked ? 'secondary' : 'ghost'} size="sm" onClick={onToggle}
      className={`h-7 text-xs gap-1 px-2 shrink-0 ${locked ? 'text-primary bg-primary/10' : 'text-muted-foreground'} ${className}`}
      title={locked ? 'Preview is locked — it stays here while you edit elsewhere. Click to unlock (follow along).' : 'Lock the preview so it stays on this sheet while you edit other tabs'}>
      {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
      {locked ? 'Locked' : 'Lock'}
    </Button>
  );
}

/** Vertical grab bar. `side` = which side of the bar the preview sits on. */
export function SplitDivider({ width, onWidth, onReset, side = 'right', min = 280, maxFrac = 0.75 }: {
  width: number; onWidth: (w: number) => void; onReset: () => void; side?: 'left' | 'right'; min?: number; maxFrac?: number;
}) {
  const start = useRef<{ x: number; w: number; total: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const total = (e.currentTarget.parentElement?.clientWidth || window.innerWidth);
    start.current = { x: e.clientX, w: width, total };
    const move = (ev: PointerEvent) => {
      const s = start.current; if (!s) return;
      const dx = ev.clientX - s.x;
      const next = side === 'right' ? s.w - dx : s.w + dx;
      onWidth(Math.max(min, Math.min(s.total * maxFrac, next)));
    };
    const up = () => { start.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    document.body.style.cursor = 'col-resize';
  };
  return (
    <div role="separator" aria-orientation="vertical" title="Drag to resize the preview · double-click to reset"
      onPointerDown={onDown} onDoubleClick={onReset}
      className="wxp-splitter relative w-3 shrink-0 hidden md:flex items-center justify-center cursor-col-resize touch-none">
      <GripVertical className="w-3 h-3 pointer-events-none" />
    </div>
  );
}
