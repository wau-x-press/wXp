import { useState, useRef, useCallback, useEffect, ReactNode } from 'react';
import { X, ZoomIn, ZoomOut, RotateCw, RotateCcw, RefreshCcw, ChevronLeft, ChevronRight, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Maximize, PanelRight, FileSearch, Download, Loader2, Scan, Undo2, Crop, Lock, Unlock, Stamp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DrawingEntry, TitleBlockData, PaperSize, PreviewPosition, ProjectDetails, DrawingSettings } from '../types';
import DrawingSheet from './DrawingSheet';
import DrawingDetailsForm from './DrawingDetailsForm';
import { DEFAULT_POS, drawingPageDims, resolveDrawingLayout, viewportDims, fitSize } from '../lib/drawingSheet';

interface Props {
  drawing: DrawingEntry;
  titleBlock: TitleBlockData;
  project: ProjectDetails;
  company: { address?: string; email?: string; phone?: string; logoUrl?: string };
  settings: DrawingSettings;
  pkgPaper: PaperSize;
  sheetOf: string;
  onPositionChange: (pos: PreviewPosition) => void;
  onChange: (patch: Partial<DrawingEntry>) => void;
  onUploadFile: (file: File) => Promise<unknown>;
  onPrev?: () => void;
  onNext?: () => void;
  onPreviewPdf: () => void;
  onDownloadPdf: () => void;
  busyPdf?: boolean;
  onClose: () => void;
  /** Page settings drop-down rendered in the top bar */
  pageSettings?: ReactNode;
}

const clampScale = (s: number) => Math.max(0.05, Math.min(10, s));

/** Fullscreen sheet editor: drag / zoom / rotate the drawing inside its title-blocked sheet, edit details alongside. */
export default function DrawingPreviewDialog(p: Props) {
  const { drawing } = p;
  const lay = resolveDrawingLayout(drawing, p.settings, p.pkgPaper);
  const page = drawingPageDims(lay.paperSize, lay.orientation);
  const [pos, setPos] = useState<PreviewPosition>(drawing.previewPosition || DEFAULT_POS);
  const posRef = useRef(pos);
  posRef.current = pos;
  const [side, setSide] = useState(() => window.innerWidth >= 900);
  const [ds, setDs] = useState(1);
  const areaRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; px: number; py: number; dist?: number; scale?: number } | null>(null);
  const vp = viewportDims(page);
  // Undo history of earlier positions
  const [undoStack, setUndoStack] = useState<PreviewPosition[]>([]);
  const snap = useCallback(() => {
    const cur = posRef.current;
    setUndoStack(st => {
      const last = st[st.length - 1];
      if (last && JSON.stringify(last) === JSON.stringify(cur)) return st;
      return [...st.slice(-49), cur];
    });
  }, []);
  const undo = () => setUndoStack(st => {
    if (!st.length) return st;
    setPos(st[st.length - 1]);
    return st.slice(0, -1);
  });
  // Zoom-to-area: drag a box (mm, relative to viewport top-left)
  const [areaMode, setAreaMode] = useState<false | 'zoom' | 'crop'>(false);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  // Locked placement: drag/zoom act on the whole page view instead
  const locked = !!pos.locked;
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const viewDrag = useRef<{ x: number; y: number; vx: number; vy: number; dist?: number; z?: number } | null>(null);
  const viewPts = useRef(new Map<number, { x: number; y: number }>());
  const zoomView = (f: number) => setView(v => ({ ...v, z: Math.max(0.5, Math.min(8, v.z * f)) }));
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  // Reset when switching drawing
  useEffect(() => { setPos(drawing.previewPosition || DEFAULT_POS); setUndoStack([]); setBox(null); setNat(null); setView({ z: 1, x: 0, y: 0 }); }, [drawing.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit position (debounced) so the register, preview and PDF stay in sync
  const onPos = p.onPositionChange;
  useEffect(() => {
    const t = setTimeout(() => onPos(pos), 150);
    return () => clearTimeout(t);
  }, [pos, onPos]);

  // Fit page into the available area
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const update = () => setDs(Math.min((el.clientWidth - 32) / page.w, (el.clientHeight - 32) / page.h, 4));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page.w, page.h, side]);

  const zoom = (f: number) => { if (posRef.current.locked) { zoomView(f); return; } snap(); setPos(q => ({ ...q, scale: clampScale(q.scale * f) })); };
  const scaleStep = (d: number) => { if (posRef.current.locked) return; snap(); setPos(q => ({ ...q, scale: clampScale(q.scale + d) })); };
  const rotate = (d: number) => { if (posRef.current.locked) return; snap(); setPos(q => ({ ...q, rotation: Math.round(((q.rotation + d) % 360 + 360) % 360 * 10) / 10 })); };
  const move = (dx: number, dy: number) => { if (posRef.current.locked) return; snap(); setPos(q => ({ ...q, x: q.x + dx, y: q.y + dy })); };
  const fit = () => { if (posRef.current.locked) return; snap(); setPos(q => ({ ...q, x: 0, y: 0, scale: 1 })); };
  const toggleLock = () => { setPos(q => ({ ...q, locked: !q.locked })); setView({ z: 1, x: 0, y: 0 }); setAreaMode(false); setBox(null); };
  const toggleStamp = () => { snap(); setPos(q => ({ ...q, stamp: q.stamp ? undefined : { x: vp.w / 2, y: vp.h - 12 } })); };
  const clearCrop = () => { snap(); setPos(q => ({ ...q, crop: undefined, x: 0, y: 0, scale: 1 })); };

  /** Crop to the selected box (old CAD borders/title blocks fall away), then centre and fit it */
  const cropToBox = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    if (!nat || Math.abs(b.x1 - b.x0) < 2 || Math.abs(b.y1 - b.y0) < 2) return;
    const q = posRef.current;
    const c = q.crop || { l: 0, t: 0, r: 1, b: 1 };
    const f = fitSize(nat.w * (c.r - c.l), nat.h * (c.b - c.t), vp, q.rotation);
    const th = -q.rotation * Math.PI / 180;
    const fr = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([px, py]) => {
      const sx = (px - vp.w / 2 - q.x) / q.scale, sy = (py - vp.h / 2 + q.y) / q.scale;
      const ux = sx * Math.cos(th) - sy * Math.sin(th), uy = sx * Math.sin(th) + sy * Math.cos(th);
      return [c.l + (ux / f.w + 0.5) * (c.r - c.l), c.t + (uy / f.h + 0.5) * (c.b - c.t)];
    });
    const cl = (v: number) => Math.max(0, Math.min(1, v));
    const n = { l: cl(Math.min(...fr.map(v => v[0]))), r: cl(Math.max(...fr.map(v => v[0]))), t: cl(Math.min(...fr.map(v => v[1]))), b: cl(Math.max(...fr.map(v => v[1]))) };
    if (n.r - n.l < 0.01 || n.b - n.t < 0.01) return;
    snap();
    setPos({ ...q, crop: n, x: 0, y: 0, scale: 1 });
  };
  const reset = () => { if (posRef.current.locked) return; snap(); setPos(DEFAULT_POS); };

  /** Scale and centre so the selected box fills the drawing area above the title block */
  const zoomToBox = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    const rw = Math.abs(b.x1 - b.x0), rh = Math.abs(b.y1 - b.y0);
    if (rw < 2 || rh < 2) return;
    const q = posRef.current;
    // Box centre relative to viewport centre (mm, y down)
    const cx = (b.x0 + b.x1) / 2 - vp.w / 2;
    const cy = (b.y0 + b.y1) / 2 - vp.h / 2;
    // Same point in un-scaled image space (screen = (x, -y) + scale * v)
    const vx = (cx - q.x) / q.scale;
    const vy = (cy + q.y) / q.scale;
    const s2 = clampScale(q.scale * Math.min(vp.w / rw, vp.h / rh));
    snap();
    setPos({ ...q, scale: Math.round(s2 * 1000) / 1000, x: -s2 * vx, y: s2 * vy });
  };

  const { onClose, onPrev, onNext } = p;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,[role="combobox"]')) return;
      if (e.key === 'Escape') onClose();
      else if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) return; // app zoom
      else if (e.key === '+' || e.key === '=') zoom(1.1);
      else if (e.key === '-') zoom(1 / 1.1);
      else if (e.key === '0') reset();
      else if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -90 : 90);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); undo(); }
      else if (e.key === 'z' || e.key === 'Z') setAreaMode(m => m ? false : 'zoom');
      else if (e.key === 'c' || e.key === 'C') setAreaMode(m => m ? false : 'crop');
      else if (e.key === 'l' || e.key === 'L') toggleLock();
      else if (e.key.startsWith('Arrow') && (e.shiftKey || e.altKey)) {
        e.preventDefault();
        const n = e.altKey ? 10 : 1;
        if (e.key === 'ArrowLeft') move(-n, 0);
        else if (e.key === 'ArrowRight') move(n, 0);
        else if (e.key === 'ArrowUp') move(0, n);
        else move(0, -n);
      }
      else if (e.key === 'ArrowLeft' && onPrev) { e.preventDefault(); onPrev(); }
      else if (e.key === 'ArrowRight' && onNext) { e.preventDefault(); onNext(); }
      else if (e.key === 'PageUp' && onPrev) onPrev();
      else if (e.key === 'PageDown' && onNext) onNext();
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [onClose, onPrev, onNext]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pointer: one finger/mouse = pan, two fingers = pinch zoom
  const toMm = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: Math.max(0, Math.min(vp.w, (e.clientX - r.left) / ds)), y: Math.max(0, Math.min(vp.h, (e.clientY - r.top) / ds)) };
  };
  const down = useCallback((e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (areaMode) { const m = toMm(e); setBox({ x0: m.x, y0: m.y, x1: m.x, y1: m.y }); return; }
    snap();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const q = posRef.current;
    drag.current = pts.length >= 2
      ? { x: 0, y: 0, px: q.x, py: q.y, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale: q.scale }
      : { x: e.clientX, y: e.clientY, px: q.x, py: q.y };
  }, [areaMode, ds, vp.w, vp.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const moveP = useCallback((e: React.PointerEvent) => {
    if (areaMode) { if (box) { const m = toMm(e); setBox(b => b && { ...b, x1: m.x, y1: m.y }); } return; }
    if (!pointers.current.has(e.pointerId) || !drag.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const d = drag.current;
    if (pts.length >= 2 && d.dist) {
      const nd = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setPos(q => ({ ...q, scale: clampScale((d.scale || 1) * nd / d.dist!) }));
    } else if (pts.length === 1) {
      setPos(q => ({ ...q, x: d.px + (e.clientX - d.x) / ds, y: d.py - (e.clientY - d.y) / ds }));
    }
  }, [ds, areaMode, box]); // eslint-disable-line react-hooks/exhaustive-deps
  const up = useCallback((e: React.PointerEvent) => {
    if (areaMode && box) { if (areaMode === 'crop') cropToBox(box); else zoomToBox(box); setBox(null); setAreaMode(false); return; }
    pointers.current.delete(e.pointerId);
    drag.current = null;
  }, [areaMode, box, nat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Locked: pan / pinch / wheel the whole page view
  const viewHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      viewPts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...viewPts.current.values()];
      viewDrag.current = pts.length >= 2
        ? { x: 0, y: 0, vx: view.x, vy: view.y, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), z: view.z }
        : { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = viewDrag.current;
      if (!d || !viewPts.current.has(e.pointerId)) return;
      viewPts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...viewPts.current.values()];
      if (pts.length >= 2 && d.dist) {
        const nd = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        setView(v => ({ ...v, z: Math.max(0.5, Math.min(8, (d.z || 1) * nd / d.dist!)) }));
      } else setView(v => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
    },
    onPointerUp: (e: React.PointerEvent) => { viewPts.current.delete(e.pointerId); viewDrag.current = null; },
    onWheel: (e: React.WheelEvent) => zoomView(e.deltaY > 0 ? 1 / 1.1 : 1.1),
  };

  const Icon = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
    <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={onClick} title={label} aria-label={label}>{children}</Button>
  );
  const Step = ({ label, onClick }: { label: string; onClick: () => void }) => (
    <Button variant="secondary" size="sm" className="h-7 px-2 text-[11px]" onClick={onClick}>{label}</Button>
  );

  return (
    <div className="fixed inset-0 z-[70] bg-background flex flex-col">
      <div className="shrink-0 h-12 flex items-center gap-2 px-2 sm:px-3 border-b border-border bg-card">
        <Icon label="Previous drawing" onClick={() => onPrev?.()}><ChevronLeft className="w-4 h-4" /></Icon>
        <div className="min-w-0 flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-primary">{drawing.number}</span>
          <span className="text-sm truncate hidden sm:inline">{drawing.title || 'Untitled'}</span>
          <span className="text-[11px] text-muted-foreground whitespace-nowrap">Sheet {p.sheetOf} · {lay.paperSize} {lay.orientation}</span>
        </div>
        <Icon label="Next drawing" onClick={() => onNext?.()}><ChevronRight className="w-4 h-4" /></Icon>
        <div className="flex-1" />
        {p.pageSettings}
        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs hidden sm:inline-flex" onClick={p.onPreviewPdf} disabled={p.busyPdf}>
          <FileSearch className="w-3.5 h-3.5" /> Check PDF
        </Button>
        <Button size="sm" className="h-8 gap-1 text-xs" onClick={p.onDownloadPdf} disabled={p.busyPdf}>
          {p.busyPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} PDF
        </Button>
        <Button variant={side ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={() => setSide(s => !s)}>
          <PanelRight className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Details</span>
        </Button>
        <Icon label="Close editor" onClick={p.onClose}><X className="w-4 h-4" /></Icon>
      </div>

      <div className="shrink-0 flex items-center justify-center gap-x-3 gap-y-1 flex-wrap px-2 py-1.5 border-b border-border bg-card/60">
        <div className="flex items-center gap-1">
          <Icon label="Zoom out (-)" onClick={() => zoom(1 / 1.1)}><ZoomOut className="w-4 h-4" /></Icon>
          <Step label="−1%" onClick={() => scaleStep(-0.01)} />
          <span className="font-mono text-xs w-12 text-center text-primary">{Math.round(pos.scale * 100)}%</span>
          <Step label="+1%" onClick={() => scaleStep(0.01)} />
          <Icon label="Zoom in (+)" onClick={() => zoom(1.1)}><ZoomIn className="w-4 h-4" /></Icon>
        </div>
        <div className="flex items-center gap-1">
          <Icon label="Rotate 90° left" onClick={() => rotate(-90)}><RotateCcw className="w-4 h-4" /></Icon>
          <Step label="−1°" onClick={() => rotate(-1)} />
          <span className="font-mono text-xs w-10 text-center">{pos.rotation}°</span>
          <Step label="+1°" onClick={() => rotate(1)} />
          <Icon label="Rotate 90° right (R)" onClick={() => rotate(90)}><RotateCw className="w-4 h-4" /></Icon>
        </div>
        <div className="flex items-center gap-1">
          <Icon label="Move left" onClick={() => move(-1, 0)}><ArrowLeft className="w-4 h-4" /></Icon>
          <Icon label="Move up" onClick={() => move(0, 1)}><ArrowUp className="w-4 h-4" /></Icon>
          <Icon label="Move down" onClick={() => move(0, -1)}><ArrowDown className="w-4 h-4" /></Icon>
          <Icon label="Move right" onClick={() => move(1, 0)}><ArrowRight className="w-4 h-4" /></Icon>
          <Icon label="Reset (0)" onClick={reset}><RefreshCcw className="w-4 h-4" /></Icon>
        </div>
        <div className="flex items-center gap-1">
          <Button variant={locked ? 'default' : 'secondary'} size="sm" className="h-8 gap-1 text-xs" onClick={toggleLock} title="Lock the drawing in place; drag/zoom then moves the whole page (L)">
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />} {locked ? 'Locked' : 'Lock'}
          </Button>
          <Button variant={areaMode === 'crop' ? 'default' : 'secondary'} size="sm" className="h-8 gap-1 text-xs" disabled={locked || !nat} onClick={() => { setAreaMode(m => m === 'crop' ? false : 'crop'); setBox(null); }} title="Drag a box around the part to keep — the rest (old borders, title blocks) is cropped away and the selection is centred to fit (C)">
            <Crop className="w-3.5 h-3.5" /> {areaMode === 'crop' ? 'Drag a box…' : 'Crop & fit'}
          </Button>
          {pos.crop && <Button variant="ghost" size="sm" className="h-8 text-xs" disabled={locked} onClick={clearCrop}>Remove crop</Button>}
          <Button variant={areaMode === 'zoom' ? 'default' : 'secondary'} size="sm" className="h-8 gap-1 text-xs" disabled={locked} onClick={() => { setAreaMode(m => m === 'zoom' ? false : 'zoom'); setBox(null); }} title="Drag a box over the part to fill the sheet (Z)">
            <Scan className="w-3.5 h-3.5" /> {areaMode === 'zoom' ? 'Drag a box…' : 'Zoom to area'}
          </Button>
          {drawing.status === 'For Construction' && (
            <Button variant={pos.stamp ? 'default' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={toggleStamp} title="Optional stamp on the drawing — the status already prints in the title block. Drag it to move.">
              <Stamp className="w-3.5 h-3.5" /> Stamp {pos.stamp ? 'on' : 'off'}
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={undo} disabled={!undoStack.length} title="Undo (Ctrl+Z)">
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </Button>
          <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={fit} title="Fit whole drawing">
            <Maximize className="w-3.5 h-3.5" /> Fit whole drawing
          </Button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0 relative">
        <div ref={areaRef} className="flex-1 min-w-0 flex items-center justify-center overflow-hidden bg-muted/60" {...(locked ? viewHandlers : {})} style={locked ? { cursor: 'grab', touchAction: 'none' } : undefined}>
          <div className="shadow-2xl" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, transformOrigin: 'center center' }}>
            <DrawingSheet
              drawing={drawing} titleBlock={p.titleBlock} project={p.project} company={p.company}
              paperSize={lay.paperSize} orientation={lay.orientation} sheetOf={p.sheetOf} ds={ds} pos={pos}
              onImageSize={(w, h) => setNat({ w, h })}
              onStampMove={pt => setPos(q => ({ ...q, stamp: pt }))}
              viewportProps={locked ? undefined : {
                onPointerDown: down, onPointerMove: moveP, onPointerUp: up, onPointerCancel: up,
                onWheel: e => zoom(e.deltaY > 0 ? 1 / 1.08 : 1.08),
                style: { cursor: areaMode ? 'crosshair' : drag.current ? 'grabbing' : 'grab' },
              }}
              viewportOverlay={box ? (
                <div className="absolute border-2 border-dashed border-primary bg-primary/15 pointer-events-none" style={{
                  left: Math.min(box.x0, box.x1) * ds, top: Math.min(box.y0, box.y1) * ds,
                  width: Math.abs(box.x1 - box.x0) * ds, height: Math.abs(box.y1 - box.y0) * ds,
                }} />
              ) : undefined}
            />
          </div>
        </div>
        {side && (
          <aside className="absolute inset-0 z-10 sm:static sm:w-[340px] shrink-0 border-l border-border bg-card overflow-y-auto p-3 space-y-3">
            <div className="flex items-center justify-between sm:hidden">
              <span className="text-sm font-semibold">Drawing details</span>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSide(false)}>Done</Button>
            </div>
            <DrawingDetailsForm drawing={drawing} settings={p.settings} pkgPaper={p.pkgPaper} onChange={p.onChange} onUploadFile={p.onUploadFile} compact />
            <p className="text-[10px] text-muted-foreground border-t border-border pt-2">
              Drag to move · scroll or pinch to zoom · C = crop & fit (box around the part to keep) · L = lock placement, then drag/zoom the whole page · Z = zoom to area (drag a box) · Ctrl+Z undo · ←/→ switch drawing · Shift+arrows nudge 1mm (Alt 10mm) · R rotates · Esc closes. The PDF uses the full-quality original file.
            </p>
          </aside>
        )}
      </div>
    </div>
  );
}
