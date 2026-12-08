/**
 * Free floating windows (v6.0). FloatingDesk lays the computer's windows out on a desk: drag a
 * window by its title bar, resize it from any edge or corner, drop it on a screen edge to snap it
 * (left / right half, corner = quarter, top = maximise). Windows that sit side by side share their
 * border, so dragging it resizes both. The layout lives in src/lib/windows.ts (per device, never
 * in a save file). WindowFrame is the window chrome: title bar with snap menu, minimise,
 * maximise / restore and close. Double-click the title bar to maximise or restore.
 */
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Minus, Maximize2, Minimize2, X, Columns2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { readPrefs } from '@/lib/prefs';
import { DeskWallpaper } from '@/components/LookSettings';
import { FRAMES, type FrameId, type Rect, type SnapZone, type WinLayout, type WindowsApi, zoneRect } from '@/lib/windows';

export interface DeskItem {
  id: FrameId;
  title: ReactNode;
  icon?: ReactNode;
  /** Extra buttons in the title bar, left of the window buttons */
  right?: ReactNode;
  /** Extra items at the end of the snap menu (e.g. "Open beside") */
  menu?: ReactNode;
  content: ReactNode;
  tour?: string;
  closable?: boolean;
  active?: boolean;
}

const MIN_W_PX = 260;
const MIN_H_PX = 150;
const EDGE_PX = 10;

// v6.0.1: a drag never re-renders the pages inside the windows (that froze slower PCs with 3D +
// Drawings open). Moving slides the window with a CSS transform; resizing shows an outline. The
// pages lay themselves out once, when the mouse is let go. Pointer moves are handled once per frame.
type Drag =
  | { kind: 'move'; id: FrameId; sx: number; sy: number; start: Rect; desk: DOMRect; moved: boolean; wasMax: boolean; last?: Rect }
  | { kind: 'resize'; id: FrameId; dir: string; sx: number; sy: number; start: Record<FrameId, Rect>; desk: DOMRect; partners: { id: FrameId; edge: 'e' | 'w' | 'n' | 's' }[]; last?: Partial<Record<FrameId, Rect>> };

const near = (a: number, b: number) => Math.abs(a - b) < 0.008;
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 0.04;

export function FloatingDesk({ layout, win, items, onActivate, empty }: {
  layout: WinLayout; win: WindowsApi; items: DeskItem[];
  /** A window was clicked (bring forward; a page window becomes the one you work in) */
  onActivate: (id: FrameId) => void;
  empty?: ReactNode;
}) {
  const deskRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [zone, setZone] = useState<SnapZone | null>(null);
  const [dragging, setDragging] = useState<'move' | string | null>(null);
  const slotEls = useRef<Partial<Record<FrameId, HTMLDivElement | null>>>({});
  const ghostEls = useRef<Partial<Record<FrameId, HTMLDivElement | null>>>({});
  const frame = useRef(0);
  const pending = useRef<PointerEvent | null>(null);
  const shownIds = items.map(i => i.id);

  const startMove = (id: FrameId, e: React.PointerEvent) => {
    if (e.button !== 0 || !deskRef.current) return;
    if ((e.target as HTMLElement).closest('button,input,select,a,[role="menuitem"]')) return;
    drag.current = { kind: 'move', id, sx: e.clientX, sy: e.clientY, start: layout.rect[id], desk: deskRef.current.getBoundingClientRect(), moved: false, wasMax: layout.max === id };
  };
  const startResize = (id: FrameId, dir: string, e: React.PointerEvent) => {
    if (e.button !== 0 || !deskRef.current) return;
    e.preventDefault(); e.stopPropagation();
    onActivate(id);
    const me = layout.rect[id];
    const partners: { id: FrameId; edge: 'e' | 'w' | 'n' | 's' }[] = [];
    // Windows that share the border being dragged move with it
    shownIds.forEach(o => {
      if (o === id || layout.max) return;
      const q = layout.rect[o];
      if (dir.includes('e') && near(q.x, me.x + me.w) && overlap(q.y, q.y + q.h, me.y, me.y + me.h)) partners.push({ id: o, edge: 'w' });
      if (dir.includes('w') && near(q.x + q.w, me.x) && overlap(q.y, q.y + q.h, me.y, me.y + me.h)) partners.push({ id: o, edge: 'e' });
      if (dir.includes('s') && near(q.y, me.y + me.h) && overlap(q.x, q.x + q.w, me.x, me.x + me.w)) partners.push({ id: o, edge: 'n' });
      if (dir.includes('n') && near(q.y + q.h, me.y) && overlap(q.x, q.x + q.w, me.x, me.x + me.w)) partners.push({ id: o, edge: 's' });
    });
    drag.current = { kind: 'resize', id, dir, sx: e.clientX, sy: e.clientY, start: { ...layout.rect }, desk: deskRef.current.getBoundingClientRect(), partners };
    setDragging(dir);
  };

  useEffect(() => {
    const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
    const showGhosts = (rects: Partial<Record<FrameId, Rect>> | null) => {
      for (const id of FRAMES) {
        const g = ghostEls.current[id]; if (!g) continue;
        const q = rects?.[id];
        if (!q) { g.style.display = 'none'; continue; }
        Object.assign(g.style, { display: 'block', left: pct(q.x), top: pct(q.y), width: pct(q.w), height: pct(q.h) });
      }
    };
    const step = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const W = d.desk.width || 1, H = d.desk.height || 1;
      const dx = (e.clientX - d.sx) / W, dy = (e.clientY - d.sy) / H;
      const minW = Math.min(0.9, MIN_W_PX / W), minH = Math.min(0.9, MIN_H_PX / H);
      if (d.kind === 'move') {
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
        if (!d.moved) {
          d.moved = true; setDragging('move');
          onActivate(d.id);
          if (d.wasMax) {
            // Pull a maximised window off: it keeps its normal size, centred under the pointer
            const px = (d.sx - d.desk.left) / W;
            d.start = { ...d.start, x: Math.min(1 - d.start.w, Math.max(0, px - d.start.w / 2)), y: 0 };
            win.setRect(d.id, d.start);
            return;
          }
        }
        const q = d.start;
        const x = Math.min(1 - q.w, Math.max(0, q.x + dx));
        const y = Math.min(Math.max(0, 1 - q.h), Math.max(0, q.y + dy));
        d.last = { ...q, x, y };
        const el = slotEls.current[d.id];
        if (el) el.style.transform = `translate(${(x - q.x) * W}px, ${(y - q.y) * H}px)`;
        // Snap zones: the pointer on a screen edge
        const px = e.clientX - d.desk.left, py = e.clientY - d.desk.top;
        const L = px <= EDGE_PX, R = px >= W - EDGE_PX, T = py <= EDGE_PX;
        let z: SnapZone | null = null;
        if (L) z = py < H * 0.2 ? 'tl' : py > H * 0.8 ? 'bl' : 'left';
        else if (R) z = py < H * 0.2 ? 'tr' : py > H * 0.8 ? 'br' : 'right';
        else if (T) z = 'top';
        if (!readPrefs().edgeSnap) z = null;
        if (z !== zoneRef.current) { zoneRef.current = z; setZone(z); }
      } else {
        const s = d.start[d.id];
        let { x, y, w, h } = s;
        if (d.dir.includes('e')) w = Math.min(1 - x, Math.max(minW, s.w + dx));
        if (d.dir.includes('s')) h = Math.min(1 - y, Math.max(minH, s.h + dy));
        if (d.dir.includes('w')) { const nx = Math.max(0, Math.min(s.x + s.w - minW, s.x + dx)); w = s.w + (s.x - nx); x = nx; }
        if (d.dir.includes('n')) { const ny = Math.max(0, Math.min(s.y + s.h - minH, s.y + dy)); h = s.h + (s.y - ny); y = ny; }
        const next: Partial<Record<FrameId, Rect>> = { [d.id]: { x, y, w, h } };
        // Partners follow the shared border, but never get smaller than their minimum
        for (const p of d.partners) {
          const q = d.start[p.id];
          if (p.edge === 'w') { const right = q.x + q.w; const nx = Math.min(right - minW, x + w); next[p.id] = { ...q, x: nx, w: right - nx }; if (nx < x + w) { w = nx - x; next[d.id] = { x, y, w, h }; } }
          if (p.edge === 'e') { const nw = Math.max(minW, x - q.x); next[p.id] = { ...q, w: nw }; if (q.x + nw > x) { const right = s.x + s.w; x = q.x + nw; w = right - x; next[d.id] = { x, y, w, h }; } }
          if (p.edge === 'n') { const bottom = q.y + q.h; const ny = Math.min(bottom - minH, y + h); next[p.id] = { ...q, y: ny, h: bottom - ny }; }
          if (p.edge === 's') { const nh = Math.max(minH, y - q.y); next[p.id] = { ...q, h: nh }; }
        }
        d.last = next;
        showGhosts(next);
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag.current) return;
      pending.current = e;
      if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; const ev = pending.current; pending.current = null; if (ev) step(ev); });
    };
    const up = () => {
      const d = drag.current;
      if (!d) return;
      if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0; }
      if (pending.current) { step(pending.current); pending.current = null; }
      drag.current = null;
      setDragging(null);
      showGhosts(null);
      if (d.kind === 'move' && d.moved) {
        const el = slotEls.current[d.id];
        if (el) el.style.transform = '';
        const z = zoneRef.current;
        if (z) win.snap(d.id, z); else if (d.last) win.setRect(d.id, d.last);
      } else if (d.kind === 'resize' && d.last) win.setRects(d.last);
      zoneRef.current = null; setZone(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (frame.current) cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [layout, win]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoneRef = useRef<SnapZone | null>(null);

  const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
  const preview = zone ? (zone === 'top' ? zoneRect('full') : zoneRect(zone)) : null;
  // Draw page windows in a steady order (the one you work in first, so help tours find it), stack by z
  const order = [...items].sort((a, b) => (a.active ? -1 : b.active ? 1 : FRAMES.indexOf(a.id) - FRAMES.indexOf(b.id)));

  return (
    <div ref={deskRef} data-tour="desk" className="relative flex-1 min-h-0 min-w-0 overflow-hidden">
      <DeskWallpaper />
      {order.map(it => {
        const maxed = layout.max === it.id;
        const q = maxed ? { x: 0, y: 0, w: 1, h: 1 } : layout.rect[it.id];
        const zi = maxed ? 60 : 10 + layout.z.indexOf(it.id);
        return (
          <div key={it.id} ref={el => { slotEls.current[it.id] = el; }} className="absolute p-[3px]" data-win-slot={it.id}
            style={{ left: pct(q.x), top: pct(q.y), width: pct(q.w), height: pct(q.h), zIndex: zi }}
            onPointerDownCapture={() => onActivate(it.id)}>
            <WindowFrame id={it.id} title={it.title} icon={it.icon} right={it.right} tour={it.tour} active={it.active}
              maximised={maxed} onMinimise={() => win.minimise(it.id)} onToggleMax={() => win.toggleMax(it.id)}
              onClose={it.closable ? () => win.close(it.id) : undefined}
              onTitleDown={e => startMove(it.id, e)}
              menu={<>
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">Snap this window</DropdownMenuLabel>
                <DropdownMenuItem data-tour="snap-left" onClick={() => win.snap(it.id, 'left')} className="text-xs gap-2"><SnapIcon z="left" /> Left half</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.snap(it.id, 'right')} className="text-xs gap-2"><SnapIcon z="right" /> Right half</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.snap(it.id, 'tl')} className="text-xs gap-2"><SnapIcon z="tl" /> Top-left quarter</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.snap(it.id, 'tr')} className="text-xs gap-2"><SnapIcon z="tr" /> Top-right quarter</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.snap(it.id, 'bl')} className="text-xs gap-2"><SnapIcon z="bl" /> Bottom-left quarter</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.snap(it.id, 'br')} className="text-xs gap-2"><SnapIcon z="br" /> Bottom-right quarter</DropdownMenuItem>
                <DropdownMenuItem onClick={() => win.toggleMax(it.id)} className="text-xs gap-2"><SnapIcon z="full" /> {maxed ? 'Restore' : 'Maximise'}</DropdownMenuItem>
                {it.menu && <><DropdownMenuSeparator />{it.menu}</>}
              </>}>
              {it.content}
            </WindowFrame>
            {!maxed && (['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const).map(dir => (
              <div key={dir} data-resize={dir} onPointerDown={e => startResize(it.id, dir, e)} className={`wxp-resize wxp-resize-${dir}`} aria-hidden="true" />
            ))}
          </div>
        );
      })}
      {items.length === 0 && empty}
      {/* Resize outlines (shown while a border is dragged; the windows follow when the mouse is let go) */}
      {FRAMES.map(id => (
        <div key={'ghost-' + id} ref={el => { ghostEls.current[id] = el; }} data-win-ghost={id} className="absolute pointer-events-none rounded-xl border-2 border-primary/80 bg-primary/10" style={{ display: 'none', zIndex: 92 }} />
      ))}
      {preview && (
        <div className="absolute pointer-events-none rounded-xl border-2 border-primary/70 bg-primary/15 transition-all duration-100" style={{ left: pct(preview.x), top: pct(preview.y), width: pct(preview.w), height: pct(preview.h), zIndex: 90 }} />
      )}
      {/* While dragging, a cover keeps PDF viewers and frames from swallowing the pointer */}
      {dragging && <div className={`absolute inset-0 z-[95] ${dragging === 'move' ? 'cursor-grabbing' : `wxp-cursor-${dragging}`}`} />}
    </div>
  );
}

function SnapIcon({ z }: { z: SnapZone }) {
  const q = zoneRect(z === 'top' ? 'full' : z);
  return (
    <span className="relative w-4 h-3 rounded-[2px] border border-current opacity-80 shrink-0">
      <span className="absolute bg-current rounded-[1px]" style={{ left: `${q.x * 100}%`, top: `${q.y * 100}%`, width: `${q.w * 100}%`, height: `${q.h * 100}%` }} />
    </span>
  );
}

export function WindowFrame({ id, title, icon, right, children, maximised, onMinimise, onToggleMax, onClose, onTitleDown, menu, className = '', style, tour, active }: {
  id: FrameId | 'notes' | 'calc'; title: ReactNode; icon?: ReactNode; right?: ReactNode; children: ReactNode;
  maximised: boolean; onMinimise: () => void; onToggleMax?: () => void; onClose?: () => void;
  onTitleDown?: (e: React.PointerEvent) => void;
  menu?: ReactNode;
  className?: string; style?: React.CSSProperties;
  /** data-tour mark for the whole window */
  tour?: string;
  active?: boolean;
}) {
  const name = typeof title === 'string' ? title : id;
  const btn = 'w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground shrink-0';
  return (
    <section data-window={id} data-maximised={maximised ? '1' : '0'} data-active={active ? '1' : '0'} data-tour={tour} style={style}
      className={`wxp-window h-full min-w-0 overflow-hidden flex flex-col ${active ? 'is-active' : ''} ${className}`}>
      <div data-tour={`win-bar-${id}`} onPointerDown={onTitleDown}
        onDoubleClick={e => { if (onToggleMax && !(e.target as HTMLElement).closest('button,input,select,a')) onToggleMax(); }}
        className={`wxp-window-bar h-8 shrink-0 flex items-center gap-1.5 pl-3 pr-1 select-none ${onTitleDown ? 'cursor-grab active:cursor-grabbing' : ''}`}
        title={onToggleMax ? 'Drag to move · drop on a screen edge to snap · double-click to maximise' : undefined}>
        {icon && <span className="text-primary shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5">{icon}</span>}
        <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground truncate min-w-0 flex-1">{title}</span>
        {right}
        {menu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={btn} data-tour="win-snap" title="Snap left / right / quarter, or open a page beside" aria-label={`Snap ${name}`}>
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[210px]">{menu}</DropdownMenuContent>
          </DropdownMenu>
        )}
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
