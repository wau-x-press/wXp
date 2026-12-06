// Shared drawing-sheet geometry. Mirrored in src/api/generateDrawingPdf.ts — keep both in sync
// so the on-screen preview matches the PDF exactly.
import { AppState, DrawingEntry, DrawingSettings, PaperSize, PreviewPosition, defaultDrawingSettings } from '../types';
import type { GenerateDrawingPdfInputType } from '@/platform/api';
import { mergedDrawings } from './sketchDrawings';

export type DwgOrientation = 'landscape' | 'portrait';
export const DWG_MARGIN = 5; // mm
export const DWG_TB_H = 28; // mm
export const PT_MM = 25.4 / 72; // 1pt in mm
export const DEFAULT_POS: PreviewPosition = { x: 0, y: 0, scale: 1, rotation: 0 };

export function drawingPageDims(paper: PaperSize, orient: DwgOrientation) {
  const [long, short] = paper === 'A3' ? [420, 297] : [297, 210];
  return orient === 'landscape' ? { w: long, h: short } : { w: short, h: long };
}

export function resolveDrawingLayout(d: DrawingEntry, s: DrawingSettings | undefined, pkgPaper: PaperSize) {
  const st = s || defaultDrawingSettings();
  if (st.uniformLayout) return { paperSize: pkgPaper, orientation: st.orientation };
  return { paperSize: d.paperSize || pkgPaper, orientation: d.orientation || st.orientation };
}

/** Viewport (drawing area) size in mm for a page */
export function viewportDims(page: { w: number; h: number }) {
  return { w: page.w - DWG_MARGIN * 2, h: page.h - DWG_MARGIN * 2 - DWG_TB_H };
}

/** Contain-fit size (mm) of an image inside the viewport, accounting for 90°-ish rotation */
export function fitSize(imgW: number, imgH: number, vp: { w: number; h: number }, rotation: number) {
  const r = (((rotation % 360) + 360) % 360) * Math.PI / 180;
  const sideways = Math.abs(Math.sin(r)) > Math.abs(Math.cos(r));
  const bw = sideways ? imgH : imgW;
  const bh = sideways ? imgW : imgH;
  const k = Math.min(vp.w / bw, vp.h / bh);
  return { w: imgW * k, h: imgH * k };
}

export const hasDrawingFile = (d: DrawingEntry) => !!(d.driveFileId || d.fileUrl || d.sketchImages?.length);

/** v3.77 — combined 3D sheet grid. All mm, cells relative to the viewport's top-left. Mirrored in generateDrawingPdf.ts. */
export const SK_GAP = 4;
export const SK_CAP = 5;
export function sketchGridCells(count: number, vpW: number, vpH: number) {
  let best = { cols: 1, rows: count, cellW: 0, cellH: 0, fit: -1 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellW = (vpW - SK_GAP * (cols + 1)) / cols;
    const cellH = (vpH - SK_GAP * (rows + 1)) / rows - SK_CAP;
    const fit = Math.min(cellW, cellH * (4 / 3));
    if (fit > best.fit) best = { cols, rows, cellW, cellH, fit };
  }
  const { cols, rows, cellW, cellH } = best;
  const gridH = rows * (cellH + SK_CAP) + (rows - 1) * SK_GAP;
  const top = (vpH - gridH) / 2;
  return Array.from({ length: count }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = r === rows - 1 ? count - r * cols : cols;
    const rowW = inRow * cellW + (inRow - 1) * SK_GAP;
    return { x: (vpW - rowW) / 2 + c * (cellW + SK_GAP), y: top + r * (cellH + SK_CAP + SK_GAP), w: cellW, h: cellH };
  });
}
export const drawingImageSrc = (d: DrawingEntry) => d.thumbnailUrl || (d.fileType === 'image' ? d.fileUrl : undefined);
export const sheetLabel = (i: number, total: number) => `${String(i + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;

/** Builds the generateDrawingPdf input. `onlyId` renders one sheet (numbered within the full set). */
export function buildDrawingPdfInput(state: AppState, onlyId?: string): GenerateDrawingPdfInputType | null {
  const withFiles = mergedDrawings(state).filter(hasDrawingFile);
  if (withFiles.length === 0) return null;
  const idx = onlyId ? withFiles.findIndex(d => d.id === onlyId) : -1;
  if (onlyId && idx < 0) return null;
  const tb = state.titleBlock;
  return {
    drawings: withFiles.map(d => {
      const lay = resolveDrawingLayout(d, state.drawingSettings, state.paperSize);
      return {
        number: d.number, title: d.title, revision: d.revision, date: d.date, status: d.status,
        fileUrl: d.fileUrl,
        // Sketch sheets use the CDN image first (Drive copy lives in the 3D Drafts folder)
        driveFileId: d.sourceSketchId && d.fileUrl ? undefined : d.driveFileId, fileType: d.fileType, scale: d.scale,
        paperSize: lay.paperSize, orientation: lay.orientation, previewPosition: d.previewPosition,
        images: d.sketchImages?.map(s => ({ url: s.url || '', title: `${s.n}. ${s.title}` })),
      };
    }),
    titleBlock: {
      designedBy: tb.designedBy, drawnBy: tb.drawnBy, checkedBy: tb.checkedBy,
      projectName: state.project.name || tb.projectName, jobNo: state.project.referenceNo || tb.jobNo, issue: tb.issue,
      client: state.project.client || tb.client, date: state.project.date || tb.date, scale: tb.scale,
      companyName: tb.companyName,
      companyAddress: state.coverPage.contactAddress,
      companyEmail: state.coverPage.contactEmail,
      companyPhone: state.coverPage.contactPhone,
      companyLogoUrl: state.coverPage.logoUrl || undefined,
    },
    paperSize: state.paperSize,
    totalSheets: withFiles.length,
    ...(idx >= 0 ? { singleDrawingIndex: idx } : {}),
  };
}

export function downloadBase64Pdf(base64: string, filename: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
