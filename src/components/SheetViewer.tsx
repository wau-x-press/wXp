import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Maximize, MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * v3.71 — the one preview viewer used by every split view and the Final Package.
 * - Ctrl/⌘ + wheel zooms around the cursor (the browser page never zooms).
 * - Plain wheel scrolls / pans inside the viewer only; drag pans; pinch zooms on touch.
 * - Fit page, Fit width, zoom %, Previous / Next sheet ("Sheet X of Y").
 * Content renders at real size and is scaled here, so preview, print and PDF stay identical.
 * Elements marked [data-no-pan] (e.g. the cover render) keep their own drag / wheel.
 */
const PAD = 16;
const MIN = 0.1, MAX = 3;
const clampZ = (z: number) => Math.max(MIN, Math.min(MAX, z));

export interface SheetViewerProps {
  children: ReactNode;
  /** Selector for one sheet / page inside the content. */
  sheetSelector?: string;
  /** Scroll to the element matching `focus.selector` whenever `focus.tick` changes. */
  focus?: { selector: string; tick: number };
  /** Called when a sheet is clicked (not dragged). */
  onSheetClick?: (el: HTMLElement) => void;
  /** Extra controls on the left of the toolbar. */
  toolbarStart?: ReactNode;
  /** Extra line under the toolbar (e.g. selected-sheet actions). */
  toolbarBelow?: ReactNode;
  initialFit?: 'width' | 'page';
  className?: string;
}

export default function SheetViewer({ children, sheetSelector = '[data-sheet]', focus, onSheetClick, toolbarStart, toolbarBelow, initialFit = 'width', className }: SheetViewerProps) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(0.5);
  const zRef = useRef(z); zRef.current = z;
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const auto = useRef<'width' | 'page' | null>(initialFit);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const [sheet, setSheet] = useState({ i: 0, n: 0 });

  const sheets = useCallback(() => [...(inner.current?.querySelectorAll<HTMLElement>(sheetSelector) ?? [])], [sheetSelector]);
  /** Unscaled position of an element inside the content. */
  const geo = (el: HTMLElement) => {
    const r = el.getBoundingClientRect(); const s = inner.current!.getBoundingClientRect(); const k = zRef.current;
    return { left: (r.left - s.left) / k, top: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
  };
  const offsetX = (k: number) => Math.max(0, (box.current!.clientWidth - (nat.w * k + PAD * 2)) / 2);

  const nearest = () => {
    const b = box.current; const list = sheets(); if (!b || !list.length) return -1;
    const br = b.getBoundingClientRect(); const cy = br.top + br.height / 2;
    let best = 0, bd = Infinity;
    list.forEach((n, i) => { const r = n.getBoundingClientRect(); const d = Math.abs(Math.max(r.top, Math.min(cy, r.bottom)) - cy) + (cy >= r.top && cy <= r.bottom ? -1e6 : 0); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const refreshSheet = () => { const n = sheets().length; setSheet(s => { const i = Math.max(0, nearest()); return s.i === i && s.n === n ? s : { i, n }; }); };

  /** Zoom to `nz`, keeping the content point under (cx, cy) fixed. */
  const zoomTo = (nz: number, cx?: number, cy?: number) => {
    const b = box.current; if (!b) return;
    nz = clampZ(nz); const k = zRef.current; if (nz === k) return;
    const px = cx ?? b.clientWidth / 2, py = cy ?? b.clientHeight / 2;
    const ux = (b.scrollLeft + px - offsetX(k) - PAD) / k, uy = (b.scrollTop + py - PAD) / k;
    pendingScroll.current = { left: ux * nz + PAD + offsetX(nz) - px, top: uy * nz + PAD - py };
    setZ(nz);
  };
  const manualZoom = (nz: number, cx?: number, cy?: number) => { auto.current = null; zoomTo(nz, cx, cy); };

  const fitWidth = () => { const b = box.current; if (!b || !nat.w) return; auto.current = 'width'; const nz = clampZ((b.clientWidth - PAD * 2 - 8) / nat.w); pendingScroll.current = { left: 0, top: b.scrollTop * nz / zRef.current }; setZ(nz); };
  const fitPage = (idx = nearest()) => {
    const b = box.current; const el = sheets()[idx];
    if (!b) return;
    if (!el) { fitWidth(); return; }
    auto.current = 'page';
    const g = geo(el);
    const nz = clampZ(Math.min((b.clientWidth - PAD * 2 - 8) / g.w, (b.clientHeight - PAD * 2) / g.h));
    pendingScroll.current = { left: g.left * nz + PAD + offsetX(nz) - (b.clientWidth - g.w * nz) / 2, top: g.top * nz + PAD - (b.clientHeight - g.h * nz) / 2 };
    setZ(nz);
  };
  const goSheet = (idx: number) => {
    const b = box.current; const el = sheets()[idx]; if (!b || !el) return;
    const g = geo(el);
    b.scrollTo({ top: g.top * zRef.current + PAD - 8, left: Math.max(0, g.left * zRef.current + PAD + offsetX(zRef.current) - (b.clientWidth - g.w * zRef.current) / 2), behavior: 'smooth' });
    setSheet(s => ({ ...s, i: idx }));
  };

  // Apply pending scroll after a zoom renders
  useLayoutEffect(() => {
    const b = box.current; const p = pendingScroll.current;
    if (b && p) { b.scrollLeft = Math.max(0, p.left); b.scrollTop = Math.max(0, p.top); pendingScroll.current = null; }
    refreshSheet();
  }, [z]); // eslint-disable-line react-hooks/exhaustive-deps

  // Measure the content at real size; keep auto-fit while the user hasn't zoomed by hand
  useLayoutEffect(() => {
    const el = inner.current, b = box.current; if (!el || !b) return;
    const ro = new ResizeObserver(() => {
      setNat(n => (n.w === el.offsetWidth && n.h === el.offsetHeight ? n : { w: el.offsetWidth, h: el.offsetHeight }));
    });
    ro.observe(el); ro.observe(b);
    return () => ro.disconnect();
  }, []);
  const boxW = useRef(0);
  useEffect(() => {
    const b = box.current; if (!b || !nat.w) return;
    const ro = new ResizeObserver(() => {
      if (b.clientWidth === boxW.current) return;
      boxW.current = b.clientWidth;
      if (auto.current === 'width') fitWidth(); else if (auto.current === 'page') fitPage();
    });
    ro.observe(b);
    return () => ro.disconnect();
  }, [nat.w > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (auto.current === 'width' && nat.w) fitWidth(); refreshSheet(); }, [nat.w]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/⌘ + wheel zoom — non-passive so the browser never zooms the page
  useEffect(() => {
    const b = box.current; if (!b) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return; // plain wheel scrolls inside the viewer (overscroll contained)
      e.preventDefault();
      const r = b.getBoundingClientRect();
      manualZoom(zRef.current * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
    };
    b.addEventListener('wheel', onWheel, { passive: false });
    return () => b.removeEventListener('wheel', onWheel);
  }); // re-bind each render so it sees the latest nat/offset

  // Drag to pan, pinch to zoom; a drag never turns into a click
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const dragged = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('[data-no-pan],input,textarea,select,[contenteditable="true"]')) return;
    dragged.current = false;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const prev = ptrs.current.get(e.pointerId); const b = box.current; if (!prev || !b) return;
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.current.size === 2) {
        const [a, c] = [...ptrs.current.values()]; const d = Math.hypot(a.x - c.x, a.y - c.y);
        const r = b.getBoundingClientRect();
        if (!pinch.current) pinch.current = { d, z: zRef.current };
        else manualZoom(pinch.current.z * (d / pinch.current.d), (a.x + c.x) / 2 - r.left, (a.y + c.y) / 2 - r.top);
        dragged.current = true; return;
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (!dragged.current && Math.abs(dx) + Math.abs(dy) < 4) { ptrs.current.set(e.pointerId, prev); return; }
      dragged.current = true;
      b.scrollLeft -= dx; b.scrollTop -= dy;
    };
    const up = (e: PointerEvent) => { ptrs.current.delete(e.pointerId); if (ptrs.current.size < 2) pinch.current = null; };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const onClickCapture = (e: React.MouseEvent) => {
    if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; return; }
    const hit = (e.target as HTMLElement).closest<HTMLElement>(sheetSelector);
    if (hit && onSheetClick) { const i = sheets().indexOf(hit); if (i >= 0) setSheet(s => ({ ...s, i })); onSheetClick(hit); }
  };

  // External focus requests
  useEffect(() => {
    if (!focus?.tick) return;
    const t = setTimeout(() => {
      const el = inner.current?.querySelector<HTMLElement>(focus.selector); if (!el) return;
      const i = sheets().indexOf(el.matches(sheetSelector) ? el : el.querySelector<HTMLElement>(sheetSelector) || el);
      if (i >= 0) goSheet(i); else { const b = box.current!; b.scrollTo({ top: geo(el).top * zRef.current + PAD - 8, behavior: 'smooth' }); }
    }, 60);
    return () => clearTimeout(t);
  }, [focus?.tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrollRaf = useRef(0);
  const onScroll = () => { cancelAnimationFrame(scrollRaf.current); scrollRaf.current = requestAnimationFrame(refreshSheet); };

  return (
    <div className={cn('h-full min-h-0 min-w-0 w-full flex flex-col bg-muted/40', className)}>
      <div className="flex items-center gap-1 px-2 py-1.5 bg-background/90 border-b border-border shrink-0 flex-wrap">
        {toolbarStart}
        <div className="ml-auto flex items-center gap-0.5">
          {sheet.n > 1 && (
            <>
              <Button size="icon" variant="ghost" className="h-7 w-7" disabled={sheet.i <= 0} onClick={() => goSheet(sheet.i - 1)} aria-label="Previous sheet"><ChevronLeft className="w-3.5 h-3.5" /></Button>
              <span className="text-[11px] tabular-nums whitespace-nowrap">Sheet {sheet.i + 1} of {sheet.n}</span>
              <Button size="icon" variant="ghost" className="h-7 w-7" disabled={sheet.i >= sheet.n - 1} onClick={() => goSheet(sheet.i + 1)} aria-label="Next sheet"><ChevronRight className="w-3.5 h-3.5" /></Button>
              <span className="w-px h-4 bg-border mx-1" />
            </>
          )}
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => manualZoom(z / 1.15)} aria-label="Zoom out"><ZoomOut className="w-3.5 h-3.5" /></Button>
          <span className="text-[11px] tabular-nums w-10 text-center" title="Ctrl + scroll to zoom">{Math.round(z * 100)}%</span>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => manualZoom(z * 1.15)} aria-label="Zoom in"><ZoomIn className="w-3.5 h-3.5" /></Button>
          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs px-2" onClick={() => fitPage()} title="Fit the current sheet (reset)"><Maximize className="w-3.5 h-3.5" /><span className="hidden xl:inline">Fit page</span></Button>
          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs px-2" onClick={fitWidth} title="Fit width"><MoveHorizontal className="w-3.5 h-3.5" /><span className="hidden xl:inline">Fit width</span></Button>
        </div>
      </div>
      {toolbarBelow}
      <div ref={box} onScroll={onScroll} onPointerDown={onPointerDown} onClickCapture={onClickCapture}
        className="flex-1 min-h-0 overflow-auto overscroll-contain relative cursor-grab active:cursor-grabbing select-none touch-none"
        title="Drag to pan · Ctrl + scroll to zoom">
        <div style={{ width: nat.w * z + PAD * 2, height: nat.h * z + PAD * 2, margin: '0 auto', position: 'relative' }}>
          <div ref={inner} style={{ position: 'absolute', left: PAD, top: PAD, width: 'max-content', transform: `scale(${z})`, transformOrigin: 'top left' }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
