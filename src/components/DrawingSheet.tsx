import { useState, useRef, ReactNode, HTMLAttributes } from 'react';
import { useDrawingImage } from '../lib/useDrawingImage';
import { DrawingEntry, TitleBlockData, ProjectDetails, PaperSize, PreviewPosition } from '../types';
import { DWG_MARGIN, DWG_TB_H, PT_MM, DEFAULT_POS, DwgOrientation, drawingPageDims, viewportDims, fitSize, drawingImageSrc, sketchGridCells, SK_CAP } from '../lib/drawingSheet';

/* Print colours are fixed (paper is white) — this component renders the printed sheet. */
const INK = '#000';
const GRAY = '#666';

export interface DrawingSheetProps {
  drawing: DrawingEntry;
  titleBlock: TitleBlockData;
  project: ProjectDetails;
  company?: { address?: string; email?: string; phone?: string; logoUrl?: string };
  paperSize: PaperSize;
  orientation: DwgOrientation;
  sheetOf: string;
  /** px per mm */
  ds: number;
  pos?: PreviewPosition;
  viewportProps?: HTMLAttributes<HTMLDivElement>;
  viewportOverlay?: ReactNode;
  imageSrc?: string;
  /** Called when the image fails to load (e.g. an expired Drive thumbnail link) */
  onImageError?: () => void;
  /** Editor only: lets the FOR CONSTRUCTION stamp be dragged (mm from viewport top-left) */
  onStampMove?: (pt: { x: number; y: number }) => void;
  /** Reports the loaded image's natural size (px) */
  onImageSize?: (w: number, h: number) => void;
}

/**
 * One printed drawing sheet: 5mm margin, bordered viewport, 28mm title block at the bottom.
 * Geometry and font sizes mirror generateDrawingPdf.ts so the preview matches the PDF.
 */
export default function DrawingSheet(p: DrawingSheetProps) {
  const page = drawingPageDims(p.paperSize, p.orientation);
  const vp = viewportDims(page);
  const pos = p.pos || p.drawing.previewPosition || DEFAULT_POS;
  const rootRef = useRef<HTMLDivElement>(null);
  const fileId = p.drawing.driveFileId;
  // Drive drawings always load through getDrawingImage; an already-loaded data: URL is reused as is
  const given = p.imageSrc?.startsWith('data:') ? p.imageSrc : undefined;
  const remote = useDrawingImage(fileId && !given ? fileId : undefined, rootRef);
  const src = fileId ? (given || remote.src) : (p.imageSrc || drawingImageSrc(p.drawing));
  const [failedSrc, setFailedSrc] = useState<string | undefined>();
  const imgFailed = !!src && failedSrc === src; // a new image clears the old failure
  const setImgFailed = (v: boolean) => setFailedSrc(v ? src : undefined);
  const failed = imgFailed || (!!fileId && !given && remote.status === 'error');
  const loading = !!fileId && !given && !failed && !remote.src;
  const retry = () => { setImgFailed(false); remote.retry(); };
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const mm = (v: number) => v * p.ds;
  const crop = pos.crop || { l: 0, t: 0, r: 1, b: 1 };
  const cw = crop.r - crop.l, ch = crop.b - crop.t;
  const fit = nat ? fitSize(nat.w * cw, nat.h * ch, vp, pos.rotation) : null;
  const stampDrag = useRef<{ cx: number; cy: number; sx: number; sy: number } | null>(null);

  return (
    <div ref={rootRef} style={{ width: mm(page.w), height: mm(page.h), background: '#fff', position: 'relative', flexShrink: 0, fontFamily: 'Helvetica, Arial, sans-serif', color: INK }}>
      <div style={{ position: 'absolute', left: mm(DWG_MARGIN), top: mm(DWG_MARGIN), width: mm(page.w - DWG_MARGIN * 2), height: mm(page.h - DWG_MARGIN * 2), border: `${Math.max(0.5, mm(0.18))}px solid ${INK}`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
        <div {...p.viewportProps} style={{ height: mm(vp.h), position: 'relative', overflow: 'hidden', touchAction: 'none', borderBottom: `${Math.max(0.5, mm(0.18))}px solid ${INK}`, ...(p.viewportProps?.style || {}) }}>
          {p.drawing.sketchImages?.length ? (
            <SketchGrid images={p.drawing.sketchImages} vp={vp} ds={p.ds} pos={pos} />
          ) : failed ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: mm(3), height: '100%', color: '#000000', fontSize: mm(4) }}>
              <span>Couldn't load —</span>
              <button type="button" data-no-pan onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); retry(); }}
                style={{ fontSize: mm(4), padding: `${mm(1.5)}px ${mm(5)}px`, border: '1px solid #888', borderRadius: 6, background: '#fff', color: '#000000', cursor: 'pointer', pointerEvents: 'auto' }}>
                Retry
              </button>
            </div>
          ) : loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#000000', fontSize: mm(4) }}>Loading…</div>
          ) : src ? (
            <div style={{
              position: 'absolute', left: '50%', top: '50%', overflow: 'hidden',
              width: fit ? mm(fit.w) : '100%', height: fit ? mm(fit.h) : '100%',
              transform: `translate(-50%, -50%) translate(${mm(pos.x)}px, ${mm(-pos.y)}px) scale(${pos.scale}) rotate(${pos.rotation}deg)`,
              transformOrigin: 'center center', pointerEvents: 'none', userSelect: 'none',
            }}>
              <img
                src={src}
                alt=""
                draggable={false}
                onLoad={e => { const w = e.currentTarget.naturalWidth, h = e.currentTarget.naturalHeight; setNat({ w, h }); p.onImageSize?.(w, h); }}
                onError={() => { if (fileId) setImgFailed(true); p.onImageError?.(); }}
                style={fit ? {
                  position: 'absolute', maxWidth: 'none', maxHeight: 'none',
                  width: mm(fit.w / cw), height: mm(fit.h / ch),
                  left: -mm(fit.w / cw) * crop.l, top: -mm(fit.h / ch) * crop.t,
                } : { maxWidth: '100%', maxHeight: '100%', opacity: 0 }}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#000000', fontSize: mm(4) }}>
              {p.drawing.driveFileId ? 'Preview not loaded — link the file (Link from folder)' : 'No drawing file uploaded'}
            </div>
          )}
          {p.drawing.status === 'For Construction' && pos.stamp && (
            <div
              data-no-pan
              onPointerDown={p.onStampMove ? e => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); stampDrag.current = { cx: e.clientX, cy: e.clientY, sx: pos.stamp!.x, sy: pos.stamp!.y }; } : undefined}
              onPointerMove={p.onStampMove ? e => { const d = stampDrag.current; if (!d) return; e.stopPropagation(); p.onStampMove!({ x: Math.max(0, Math.min(vp.w, d.sx + (e.clientX - d.cx) / p.ds)), y: Math.max(0, Math.min(vp.h, d.sy + (e.clientY - d.cy) / p.ds)) }); } : undefined}
              onPointerUp={p.onStampMove ? e => { e.stopPropagation(); stampDrag.current = null; } : undefined}
              onWheel={e => e.stopPropagation()}
              style={{ position: 'absolute', left: mm(pos.stamp.x), top: mm(pos.stamp.y), transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap', fontWeight: 700, letterSpacing: '0.12em', fontSize: mm(14 * PT_MM), color: '#c41e1e', border: `${Math.max(1, mm(0.5))}px solid #c41e1e`, padding: `${mm(1)}px ${mm(3)}px`, background: 'rgba(255,255,255,0.85)', cursor: p.onStampMove ? 'move' : undefined, pointerEvents: p.onStampMove ? 'auto' : 'none', touchAction: 'none' }}
              title={p.onStampMove ? 'Drag to move the stamp' : undefined}
            >FOR CONSTRUCTION</div>
          )}
          {p.viewportOverlay}
        </div>
        <SheetTitleBlock {...p} />
      </div>
    </div>
  );
}

/** v3.77 — combined 3D sheet: sketches in a grid with numbered captions (mirrors generateDrawingPdf.ts). */
function SketchGrid({ images, vp, ds, pos }: { images: NonNullable<DrawingEntry['sketchImages']>; vp: { w: number; h: number }; ds: number; pos: PreviewPosition }) {
  const cells = sketchGridCells(images.length, vp.w, vp.h);
  return (
    <div style={{ position: 'absolute', inset: 0, transform: `translate(${pos.x * ds}px, ${-pos.y * ds}px) scale(${pos.scale})`, transformOrigin: 'center center', pointerEvents: 'none' }}>
      {images.map((im, i) => {
        const c = cells[i];
        return (
          <div key={im.id} style={{ position: 'absolute', left: c.x * ds, top: c.y * ds, width: c.w * ds }}>
            <div style={{ height: c.h * ds, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {im.url
                ? <img src={im.url} alt="" draggable={false} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', userSelect: 'none' }} />
                : <span style={{ fontSize: 4 * ds, color: GRAY }}>No image</span>}
            </div>
            <div style={{ height: SK_CAP * ds, fontSize: 9 * PT_MM * ds, fontWeight: 700, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: `${SK_CAP * ds}px` }}>{im.n}. {im.title}</div>
          </div>
        );
      })}
    </div>
  );
}

const NAVY = '#1e3757';
const SLATE = '#6b788c';
const HAIR = '#737a87';
function statusColors(st: string) {
  // Low-ink: coloured text only, no fills (reads fine in black & white)
  if (st === 'For Construction') return { ink: '#bf1c1c' };
  if (/approval|review/i.test(st)) return { ink: '#9a6a00' };
  if (/tender/i.test(st)) return { ink: '#2966b3' };
  return { ink: NAVY };
}

/** v3.78 title block — mirrors drawTitleBlock in generateDrawingPdf.ts (TB_COLS). */
function SheetTitleBlock({ drawing, titleBlock: tb, project, company, sheetOf, ds }: DrawingSheetProps) {
  const pt = (n: number) => `${n * PT_MM * ds}px`;
  const line = `${Math.max(0.5, 0.18 * ds)}px solid ${HAIR}`;
  const heavy = `${Math.max(0.5, 0.42 * ds)}px solid ${NAVY}`;
  const side = `${Math.max(0.5, 0.42 * ds)}px solid ${NAVY}`;
  const thin = `${Math.max(0.5, 0.18 * ds)}px solid ${HAIR}`;
  const pad = 1.5 * ds;
  const ell = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
  const Label = ({ children, color = SLATE }: { children: ReactNode; color?: string }) => <div style={{ fontSize: pt(5.2), fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>{children}</div>;
  const Val = ({ children, size = 8, color = INK }: { children: ReactNode; size?: number; color?: string }) => <div style={{ fontSize: pt(size), fontWeight: 700, color, lineHeight: 1.15, ...ell }}>{children || '\u00a0'}</div>;
  const Cell = ({ l, v, size, color, flex = 1, last }: { l: string; v: ReactNode; size?: number; color?: string; flex?: number; last?: boolean }) => (
    <div style={{ flex, borderBottom: last ? undefined : thin, padding: `${0.8 * ds}px ${pad}px ${1.2 * ds}px`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 0, overflow: 'hidden' }}>
      <Label>{l}</Label><Val size={size} color={color}>{v}</Val>
    </div>
  );
  const col = (last?: boolean) => ({ borderRight: last ? undefined : line, display: 'flex', flexDirection: 'column' as const, minWidth: 0 });
  const sc = statusColors(drawing.status || '');
  const date = drawing.date || tb.date;
  const contact = [company?.email, company?.phone].filter(Boolean).join('  ·  ');
  const num = drawing.number || '—';

  return (
    <div style={{ height: DWG_TB_H * ds, display: 'grid', gridTemplateColumns: '8% 15% 35% 11% 12% 19%', background: '#fff', borderTop: heavy, borderBottom: heavy, borderLeft: side, borderRight: side, boxSizing: 'border-box' }}>
      <div style={col()}>
        <Cell l="Designed" v={tb.designedBy} size={9} /><Cell l="Drawn" v={tb.drawnBy} size={9} /><Cell l="Checked" v={tb.checkedBy} size={9} last />
      </div>
      <div style={{ ...col(), display: 'grid', gridTemplateColumns: '16% 46% 38%', gridTemplateRows: '1fr 1fr 2fr 2fr' }}>
        {['Rev', 'Description', 'Date'].map((h, i) => (
          <div key={h} style={{ borderBottom: `${Math.max(0.5, 0.2 * ds)}px solid ${NAVY}`, borderRight: i < 2 ? thin : undefined, fontSize: pt(5.2), fontWeight: 700, letterSpacing: '0.08em', color: NAVY, padding: `0 ${ds}px`, display: 'flex', alignItems: 'center', ...ell }}>{h.toUpperCase()}</div>
        ))}
        {[0, 1, 2].flatMap(r => [0, 1, 2].map(c => (
          <div key={`${r}-${c}`} style={{ borderBottom: r < 2 ? thin : undefined, borderRight: c < 2 ? thin : undefined, padding: `0 ${ds}px`, display: 'flex', alignItems: 'center', fontSize: pt(7), fontWeight: c === 0 ? 700 : 400, ...ell }}>
            {r === 0 ? [tb.issue || 'A', drawing.status, date][c] : ''}
          </div>
        )))}
      </div>
      <div style={col()}>
        <Cell flex={38} l="Project" v={tb.projectName || project.name} size={9} />
        <Cell flex={38} l="Drawing title" v={(drawing.title || tb.drawingTitle || '').toUpperCase()} size={11} color={NAVY} />
        <div style={{ flex: 24, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          {[['Scale', drawing.scale || tb.scale || '1:100'], ['Date', date]].map(([l, v], i) => (
            <div key={l} style={{ borderRight: i === 0 ? thin : undefined, padding: `0 ${pad}px`, display: 'flex', alignItems: 'center', gap: 2 * ds, ...ell }}>
              <span style={{ fontSize: pt(5.2), fontWeight: 700, letterSpacing: '0.08em', color: SLATE }}>{l.toUpperCase()}</span><span style={{ fontSize: pt(8), fontWeight: 700 }}>{v}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={col()}>
        <Cell l="Job no." v={tb.jobNo} size={8.5} /><Cell l="Sheet" v={sheetOf} size={8.5} /><Cell l="Revision" v={tb.issue} size={8.5} last />
      </div>
      <div style={col()}>
        <div style={{ padding: `${0.8 * ds}px ${pad}px 0` }}><Label>Drawing no.</Label></div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: pt(Math.max(10, Math.min(22, 60 / Math.max(1, num.length) * 1.6))), fontWeight: 700, color: NAVY, ...ell }}>{num}</div>
        <div style={{ height: 5 * ds, borderTop: thin, color: sc.ink, fontSize: pt(6), fontWeight: 700, letterSpacing: '0.08em', display: 'flex', alignItems: 'center', justifyContent: 'center', ...ell }}>{(drawing.status || '').toUpperCase()}</div>
      </div>
      <div style={col(true)}>
        <div style={{ flex: 62, borderBottom: thin, padding: `${1.2 * ds}px ${pad}px`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 * ds, flex: 1, minHeight: 0 }}>
            {company?.logoUrl
              ? <img src={company.logoUrl} alt="Logo" style={{ height: '100%', maxHeight: 12 * ds, maxWidth: '42%', objectFit: 'contain', display: 'block' }} />
              : <div style={{ fontSize: pt(22), fontWeight: 700, lineHeight: 1 }}><span style={{ color: SLATE }}>w</span><span style={{ color: NAVY }}>X</span><span style={{ color: SLATE }}>p</span></div>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: pt(9), fontWeight: 700, color: NAVY, lineHeight: 1.1, ...ell }}>{tb.companyName || 'wXp'}</div>
              <div style={{ fontSize: pt(4.2), fontWeight: 700, color: SLATE, letterSpacing: '0.08em', ...ell }}>DRAFTING / QS / ESTIMATING / PM</div>
            </div>
          </div>
          <div>
            {contact && <div style={{ fontSize: pt(5), color: INK, ...ell }}>{contact}</div>}
            <div style={{ fontSize: pt(3.8), color: SLATE, ...ell }}>© {tb.companyName || 'wXp'} · Do not scale · Verify all dimensions on site</div>
          </div>
        </div>
        <Cell flex={38} l="Client" v={tb.client || project.client} size={14} color={NAVY} last />
      </div>
    </div>
  );
}
