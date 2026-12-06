import { z } from 'zod';
import { getFile, blobForUrl } from '../files';
function bytesToB64(bytes: Uint8Array): string { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
import { PDFDocument, StandardFonts, rgb, degrees, PDFPage, PDFFont, PDFImage, pushGraphicsState, popGraphicsState, concatTransformationMatrix, rectangle, clip, endPath } from 'pdf-lib';

const MM = 2.8346; // 1mm in PDF points

const previewPositionSchema = z.object({
  x: z.number(),
  y: z.number(),
  scale: z.number(),
  rotation: z.number(),
  crop: z.object({ l: z.number(), t: z.number(), r: z.number(), b: z.number() }).optional(),
  locked: z.boolean().optional(),
  stamp: z.object({ x: z.number(), y: z.number() }).optional(),
}).optional();

const drawingSchema = z.object({
  number: z.string(),
  title: z.string(),
  revision: z.string(),
  date: z.string(),
  status: z.string(),
  fileUrl: z.string().optional(),
  driveFileId: z.string().optional(),
  fileType: z.string().optional(),
  scale: z.string().optional(),
  paperSize: z.enum(['A3', 'A4']).optional(),
  orientation: z.enum(['landscape', 'portrait']).optional(),
  previewPosition: previewPositionSchema,
  images: z.array(z.object({ url: z.string(), title: z.string() })).optional(),
});

/* Mirrors sketchGridCells in src/lib/drawingSheet.ts (mm, cells from the viewport's top-left) */
const SK_GAP = 4, SK_CAP = 5;
function sketchGridCells(count: number, vpW: number, vpH: number) {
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

const titleBlockSchema = z.object({
  designedBy: z.string(),
  drawnBy: z.string(),
  checkedBy: z.string(),
  projectName: z.string(),
  drawingTitle: z.string().optional(),
  jobNo: z.string(),
  sheetNo: z.string().optional(),
  issue: z.string(),
  client: z.string(),
  date: z.string(),
  scale: z.string(),
  companyName: z.string(),
  companyAddress: z.string().optional(),
  companyEmail: z.string().optional(),
  companyPhone: z.string().optional(),
  companyTagline: z.string().optional(),
  companyLogoUrl: z.string().optional(),
});

/** Fetch file bytes — from the local store (driveFileId "local:<id>") or a URL (wxp-files/…, blob:, data:, https:). */
async function fetchDrawingBytes(dwg: { fileUrl?: string; driveFileId?: string }): Promise<Uint8Array | null> {
  try {
    if (dwg.driveFileId?.startsWith('local:')) {
      const f = await getFile(dwg.driveFileId.slice(6));
      if (f) return new Uint8Array(await f.blob.arrayBuffer());
    }
    if (dwg.fileUrl) {
      const blob = await blobForUrl(dwg.fileUrl);
      if (blob) return new Uint8Array(await blob.arrayBuffer());
    }
  } catch (err) { console.error('Failed to read drawing file:', err); }
  return null;
}

const isPdfBytes = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF

/**
 * Places content the same way the on-screen DrawingSheet does: contain-fit inside the viewport
 * (rotation-aware), times pos.scale, offset pos.x/pos.y mm (y up), rotated clockwise about its centre.
 */
function placement(srcW: number, srcH: number, vpW: number, vpH: number, cx: number, cy: number, pos: { x: number; y: number; scale: number; rotation: number }, srcRot = 0) {
  // srcRot = the source PDF page's own /Rotate (clockwise). Screen previews already show it applied,
  // so it is added to the user's rotation; without it CAD sheets saved with /Rotate came out sideways.
  pos = { ...pos, rotation: pos.rotation + srcRot };
  const rNorm = (((pos.rotation % 360) + 360) % 360) * Math.PI / 180;
  const sideways = Math.abs(Math.sin(rNorm)) > Math.abs(Math.cos(rNorm));
  const k = Math.min(vpW / (sideways ? srcH : srcW), vpH / (sideways ? srcW : srcH)) * pos.scale;
  const w = srcW * k, h = srcH * k;
  const ccx = cx + pos.x * MM, ccy = cy + pos.y * MM;
  const t = -pos.rotation * Math.PI / 180; // pdf-lib rotates counter-clockwise about the bottom-left corner
  const ox = (w / 2) * Math.cos(t) - (h / 2) * Math.sin(t);
  const oy = (w / 2) * Math.sin(t) + (h / 2) * Math.cos(t);
  return { x: ccx - ox, y: ccy - oy, width: w, height: h, rotate: degrees(-pos.rotation) };
}

type Pos = { x: number; y: number; scale: number; rotation: number; crop?: { l: number; t: number; r: number; b: number } };

/**
 * Draws source content (raw size srcW×srcH, own /Rotate srcRot) like the on-screen sheet, honouring the crop
 * window: the cropped part is contain-fitted, and everything outside it is clipped away.
 */
function drawPlaced(page: PDFPage, draw: (o: ReturnType<typeof placement>) => void, srcW: number, srcH: number, vpW: number, vpH: number, cx: number, cy: number, pos: Pos, srcRot = 0) {
  const c = pos.crop;
  if (!c || (c.l <= 0 && c.t <= 0 && c.r >= 1 && c.b >= 1)) { draw(placement(srcW, srcH, vpW, vpH, cx, cy, pos, srcRot)); return; }
  const side = (r: number) => { const a = (((r % 360) + 360) % 360) * Math.PI / 180; return Math.abs(Math.sin(a)) > Math.abs(Math.cos(a)); };
  // Displayed (upright) image size = what the editor sees
  const [Wd, Hd] = side(srcRot) ? [srcH, srcW] : [srcW, srcH];
  const Wc = Wd * (c.r - c.l), Hc = Hd * (c.b - c.t);
  const sw = side(pos.rotation);
  const k = Math.min(vpW / (sw ? Hc : Wc), vpH / (sw ? Wc : Hc)) * pos.scale;
  const ccx = cx + pos.x * MM, ccy = cy + pos.y * MM;
  // Crop centre offset from full-image centre (display coords, y down), rotated clockwise into page coords (y up)
  const dx = ((c.l + c.r) / 2 - 0.5) * Wd * k, dy = ((c.t + c.b) / 2 - 0.5) * Hd * k;
  const th = pos.rotation * Math.PI / 180;
  const fx = ccx - (dx * Math.cos(th) - dy * Math.sin(th));
  const fy = ccy + (dx * Math.sin(th) + dy * Math.cos(th));
  // Full image placed at (fx, fy): reuse placement with a matching scale
  const kFull = Math.min(vpW / (side(pos.rotation + srcRot) ? srcH : srcW), vpH / (side(pos.rotation + srcRot) ? srcW : srcH));
  const o = placement(srcW, srcH, vpW, vpH, cx, cy, { ...pos, x: (fx - cx) / MM, y: (fy - cy) / MM, scale: k / kFull }, srcRot);
  // Clip to the rotated crop rectangle
  const t = -th, co = Math.cos(t), si = Math.sin(t);
  const w = Wc * k, h = Hc * k;
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(co, si, -si, co, ccx, ccy), rectangle(-w / 2, -h / 2, w, h), clip(), endPath(),
    concatTransformationMatrix(co, -si, si, co, 0, 0), concatTransformationMatrix(1, 0, 0, 1, -ccx, -ccy));
  draw(o);
  page.pushOperators(popGraphicsState());
}


export async function generateDrawingPdf(input: any): Promise<any> {
    const outputPdf = await PDFDocument.create();
    const helvetica = await outputPdf.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await outputPdf.embedFont(StandardFonts.HelveticaBold);
    // Cover-page logo, shown above the company name in each title block
    let logo: PDFImage | undefined;
    if (input.titleBlock.companyLogoUrl) {
      try {
        const lb = new Uint8Array(await (await blobForUrl(input.titleBlock.companyLogoUrl))!.arrayBuffer());
        try { logo = await outputPdf.embedPng(lb); } catch { logo = await outputPdf.embedJpg(lb); }
      } catch { logo = undefined; }
    }

    // Filter to single drawing if requested
    const drawingsToProcess = input.singleDrawingIndex !== undefined
      ? [input.drawings[input.singleDrawingIndex]].filter(Boolean)
      : input.drawings;

    for (let i = 0; i < drawingsToProcess.length; i++) {
      const dwg = drawingsToProcess[i];
      const globalIndex = input.singleDrawingIndex !== undefined ? input.singleDrawingIndex : i;
      const sheetNum = `${String(globalIndex + 1).padStart(2, '0')}/${String(input.totalSheets).padStart(2, '0')}`;
      const pos = dwg.previewPosition || { x: 0, y: 0, scale: 1, rotation: 0 };

      // Per-drawing paper size (falls back to project-level)
      const dwgPaperSize = dwg.paperSize || input.paperSize;
      const [longMm, shortMm] = dwgPaperSize === 'A3' ? [420, 297] : [297, 210];
      const portrait = dwg.orientation === 'portrait';
      const pageWidth = (portrait ? shortMm : longMm) * MM;
      const pageHeight = (portrait ? longMm : shortMm) * MM;

      const outerMargin = 5 * MM;
      const borderThickness = 0.5; // thin border matching title block
      const titleBlockHeight = 28 * MM;

      // Viewport model: thick outer border frames the entire sheet
      // Viewport (drawing area) is top ~80%, title block is bottom ~20%
      const innerLeft = outerMargin;
      const innerBottom = outerMargin;
      const innerWidth = pageWidth - outerMargin * 2;
      const innerHeight = pageHeight - outerMargin * 2;

      // Title block sits at the bottom of the inner area
      const tbY0 = innerBottom;
      const tbHeight = titleBlockHeight;

      // Viewport sits above the title block
      const vpY0 = tbY0 + tbHeight;
      const vpHeight = innerHeight - tbHeight;
      const vpWidth = innerWidth;

      const page = outputPdf.addPage([pageWidth, pageHeight]);

      // Draw thick outer border (the sheet border)
      page.drawRectangle({
        x: innerLeft,
        y: innerBottom,
        width: innerWidth,
        height: innerHeight,
        borderColor: rgb(0, 0, 0),
        borderWidth: borderThickness,
      });

      // Draw dividing line between viewport and title block
      page.drawLine({
        start: { x: innerLeft, y: vpY0 },
        end: { x: innerLeft + innerWidth, y: vpY0 },
        thickness: borderThickness,
        color: rgb(0, 0, 0),
      });

      // Embed drawing content into viewport area
      let embeddedOk = false;
      const fileBytes = dwg.images?.length ? null : await fetchDrawingBytes(dwg);

      // v3.77 — combined 3D sheet: grid of sketch images with numbered captions (mirrors SketchGrid in DrawingSheet.tsx)
      if (dwg.images?.length) {
        const cells = sketchGridCells(dwg.images.length, vpWidth / MM, vpHeight / MM);
        const vpTop = vpY0 + vpHeight;
        const cxV = innerLeft + vpWidth / 2, cyV = vpY0 + vpHeight / 2;
        // Whole grid moves/zooms with the sheet's Adjust position (y up in mm, like single images)
        const tx = (xmm: number) => cxV + ((innerLeft + xmm * MM) - cxV) * pos.scale + pos.x * MM;
        const ty = (ymmFromTop: number) => cyV + ((vpTop - ymmFromTop * MM) - cyV) * pos.scale + pos.y * MM;
        for (let k = 0; k < dwg.images.length; k++) {
          const im = dwg.images[k], c = cells[k];
          const bytes = im.url ? await fetchDrawingBytes({ fileUrl: im.url }) : null;
          if (bytes && !isPdfBytes(bytes)) {
            try {
              let img;
              try { img = await outputPdf.embedPng(bytes); } catch { img = await outputPdf.embedJpg(bytes); }
              const kf = Math.min(c.w / img.width, c.h / img.height);
              const w = img.width * kf, h = img.height * kf;
              const x0 = c.x + (c.w - w) / 2, y0 = c.y + (c.h - h) / 2;
              page.drawImage(img, { x: tx(x0), y: ty(y0 + h), width: w * MM * pos.scale, height: h * MM * pos.scale });
            } catch (err) { console.error('Failed to embed sketch:', err); }
          }
          const size = 9 * pos.scale;
          let cap = im.title;
          const maxW = c.w * MM * pos.scale;
          while (cap.length > 1 && helveticaBold.widthOfTextAtSize(cap, size) > maxW) cap = cap.slice(0, -2) + '…';
          const capW = helveticaBold.widthOfTextAtSize(cap, size);
          page.drawText(cap, { x: tx(c.x + c.w / 2) - capW / 2, y: ty(c.y + c.h + SK_CAP * 0.7), size, font: helveticaBold, color: rgb(0, 0, 0) });
        }
        embeddedOk = true;
      }

      if (fileBytes) {
        try {
          const areaCenterX = innerLeft + vpWidth / 2;
          const areaCenterY = vpY0 + vpHeight / 2;

          if (isPdfBytes(fileBytes)) {
            const srcDoc = await PDFDocument.load(fileBytes, { ignoreEncryption: true });
            const srcPages = srcDoc.getPages();

            if (srcPages.length > 0) {
              const [embeddedPage] = await outputPdf.embedPdf(srcDoc, [0]);
              drawPlaced(page, o => page.drawPage(embeddedPage, o), embeddedPage.width, embeddedPage.height, vpWidth, vpHeight, areaCenterX, areaCenterY, pos, srcPages[0].getRotation().angle);
              embeddedOk = true;

              // Extra pages
              for (let p = 1; p < srcPages.length; p++) {
                const extraPage = outputPdf.addPage([pageWidth, pageHeight]);
                // Draw border on extra pages too
                extraPage.drawRectangle({ x: innerLeft, y: innerBottom, width: innerWidth, height: innerHeight, borderColor: rgb(0, 0, 0), borderWidth: borderThickness });
                extraPage.drawLine({ start: { x: innerLeft, y: vpY0 }, end: { x: innerLeft + innerWidth, y: vpY0 }, thickness: borderThickness, color: rgb(0, 0, 0) });

                const [embExtra] = await outputPdf.embedPdf(srcDoc, [p]);
                extraPage.drawPage(embExtra, placement(embExtra.width, embExtra.height, vpWidth, vpHeight, areaCenterX, areaCenterY, { x: 0, y: 0, scale: 1, rotation: 0 }, srcPages[p].getRotation().angle));
                const extraSheetNum = `${String(globalIndex + 1).padStart(2, '0')}-${p + 1}/${String(input.totalSheets).padStart(2, '0')}`;
                drawTitleBlock(extraPage, { ...input.titleBlock, logo, drawingTitle: dwg.title, sheetNo: extraSheetNum, scale: dwg.scale || input.titleBlock.scale }, dwg, innerLeft, tbY0, innerWidth, tbHeight, helvetica, helveticaBold);
              }
            }
          } else {
            // Image file
            let embeddedImage;
            try {
              embeddedImage = await outputPdf.embedPng(fileBytes);
            } catch {
              embeddedImage = await outputPdf.embedJpg(fileBytes);
            }

            drawPlaced(page, o => page.drawImage(embeddedImage, o), embeddedImage.width, embeddedImage.height, vpWidth, vpHeight, areaCenterX, areaCenterY, pos);
            embeddedOk = true;
          }
        } catch (err) {
          console.error('Failed to embed drawing:', err);
        }
      }

      if (!embeddedOk) {
        const vpCenterX = innerLeft + vpWidth / 2;
        const vpCenterY = vpY0 + vpHeight / 2;
        page.drawText(`Drawing: ${dwg.title || dwg.number}`, { x: vpCenterX - 80, y: vpCenterY, size: 14, font: helvetica, color: rgb(0.5, 0.5, 0.5) });
        page.drawText('(Original file could not be embedded)', { x: vpCenterX - 100, y: vpCenterY - 20, size: 10, font: helvetica, color: rgb(0.7, 0.7, 0.7) });
      }

      // Clip: mask anything outside the viewport area with white rectangles
      // Top mask (above viewport)
      page.drawRectangle({ x: 0, y: vpY0 + vpHeight, width: pageWidth, height: pageHeight - (vpY0 + vpHeight), color: rgb(1, 1, 1) });
      // Bottom mask (below title block)
      page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: innerBottom, color: rgb(1, 1, 1) });
      // Left mask
      page.drawRectangle({ x: 0, y: 0, width: innerLeft, height: pageHeight, color: rgb(1, 1, 1) });
      // Right mask
      page.drawRectangle({ x: innerLeft + innerWidth, y: 0, width: pageWidth - (innerLeft + innerWidth), height: pageHeight, color: rgb(1, 1, 1) });

      // Re-draw the border and dividing line on top of masks
      page.drawRectangle({
        x: innerLeft,
        y: innerBottom,
        width: innerWidth,
        height: innerHeight,
        borderColor: rgb(0, 0, 0),
        borderWidth: borderThickness,
      });
      page.drawLine({
        start: { x: innerLeft, y: vpY0 },
        end: { x: innerLeft + innerWidth, y: vpY0 },
        thickness: borderThickness,
        color: rgb(0, 0, 0),
      });

      // Optional, movable FOR CONSTRUCTION stamp (outline only — low ink)
      if (dwg.status === 'For Construction' && pos.stamp) {
        const red = rgb(0.77, 0.12, 0.12), size = 14, txt = 'FOR CONSTRUCTION';
        const tw = helveticaBold.widthOfTextAtSize(txt, size);
        const sx = innerLeft + pos.stamp.x * MM, sy = vpY0 + vpHeight - pos.stamp.y * MM;
        const bw = tw + 6 * MM, bh = size + 2 * MM;
        page.drawRectangle({ x: sx - bw / 2, y: sy - bh / 2, width: bw, height: bh, color: rgb(1, 1, 1), opacity: 0.85, borderColor: red, borderWidth: 1.4 });
        page.drawText(txt, { x: sx - tw / 2, y: sy - size * 0.35, size, font: helveticaBold, color: red });
      }

      // Draw title block
      drawTitleBlock(page, {
        ...input.titleBlock,
        logo,
        drawingTitle: dwg.title || input.titleBlock.drawingTitle || '',
        sheetNo: sheetNum,
        scale: dwg.scale || input.titleBlock.scale,
      }, dwg, innerLeft, tbY0, innerWidth, tbHeight, helvetica, helveticaBold);
    }

    const pdfBytes = await outputPdf.save();
    const pdfBase64 = bytesToB64(pdfBytes);

    return {
      success: true,
      pdfBase64,
      message: `Generated PDF with ${drawingsToProcess.length} drawing sheet(s)`,
    };
}

interface TitleBlockInfo {
  designedBy: string;
  drawnBy: string;
  checkedBy: string;
  projectName: string;
  drawingTitle?: string;
  jobNo: string;
  sheetNo?: string;
  issue: string;
  client: string;
  date: string;
  scale: string;
  companyName: string;
  companyAddress?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyTagline?: string;
  logo?: PDFImage;
}

interface DrawingInfo {
  number: string;
  title: string;
  revision: string;
  date: string;
  status: string;
}

// v3.78 title block — mirrored in SheetTitleBlock (DrawingSheet.tsx). Column widths: TB_COLS.
const TB_COLS = [0.08, 0.15, 0.35, 0.11, 0.12, 0.19];
const NAVY = rgb(0.118, 0.216, 0.341);
const SLATE = rgb(0.42, 0.47, 0.55);
const HAIR = rgb(0.45, 0.48, 0.53);
function statusColors(st: string) {
  // Low-ink: coloured text only, no fills
  if (st === 'For Construction') return { ink: rgb(0.75, 0.11, 0.11) };
  if (/approval|review/i.test(st)) return { ink: rgb(0.6, 0.42, 0) };
  if (/tender/i.test(st)) return { ink: rgb(0.16, 0.4, 0.7) };
  return { ink: NAVY };
}

function drawTitleBlock(
  page: PDFPage,
  tb: TitleBlockInfo,
  dwg: DrawingInfo,
  x0: number,
  y0: number,
  totalW: number,
  tbHeight: number,
  font: PDFFont,
  fontBold: PDFFont,
) {
  const y1 = y0 + tbHeight;
  const black = rgb(0, 0, 0);
  const gray = SLATE;
  const lw = 0.35;
  const pad = 1.5 * MM;
  const hLine = (xa: number, xb: number, y: number, c = black, t = lw) => page.drawLine({ start: { x: xa, y }, end: { x: xb, y }, thickness: t, color: c });
  const vLine = (x: number) => page.drawLine({ start: { x, y: y0 + 1.1 }, end: { x, y: y1 - 1.1 }, thickness: 0.6, color: HAIR });
  const label = (t: string, x: number, yTop: number, w: number, c = gray) => drawText(page, t.toUpperCase(), x + pad, yTop - 2.6 * MM, 5.2, fontBold, c, w - pad * 2);
  const value = (t: string, x: number, yBot: number, w: number, size: number, c = black) => drawText(page, t, x + pad, yBot + 1.6 * MM, size, fontBold, c, w - pad * 2);

  page.drawRectangle({ x: x0, y: y0, width: totalW, height: tbHeight, color: rgb(1, 1, 1) });
  const xs: number[] = [x0];
  TB_COLS.forEach(f => xs.push(xs[xs.length - 1] + totalW * f));
  xs.slice(1, -1).forEach(vLine);
  // v3.79 premium frame: balanced heavy navy rules top + bottom, fine sides
  page.drawLine({ start: { x: x0, y: y0 }, end: { x: x0, y: y1 }, thickness: 1.2, color: NAVY });
  page.drawLine({ start: { x: x0 + totalW, y: y0 }, end: { x: x0 + totalW, y: y1 }, thickness: 1.2, color: NAVY });
  page.drawLine({ start: { x: x0, y: y1 }, end: { x: x0 + totalW, y: y1 }, thickness: 1.2, color: NAVY });
  page.drawLine({ start: { x: x0, y: y0 }, end: { x: x0 + totalW, y: y0 }, thickness: 1.2, color: NAVY });

  // 1 · Personnel
  const [pa, pb] = [xs[0], xs[1]];
  const r3 = tbHeight / 3;
  hLine(pa, pb, y0 + r3, HAIR, 0.5); hLine(pa, pb, y0 + r3 * 2, HAIR, 0.5);
  ([['Designed', tb.designedBy], ['Drawn', tb.drawnBy], ['Checked', tb.checkedBy]] as const).forEach(([l, v], i) => {
    const top = y1 - r3 * i;
    label(l, pa, top, pb - pa); value(v, pa, top - r3, pb - pa, 9);
  });

  // 2 · Revisions
  const [ra, rb] = [xs[1], xs[2]];
  const rw = rb - ra;
  const head = r3 / 2;
  hLine(ra, rb, y1 - head, NAVY, 0.6);
  const rc = [ra, ra + rw * 0.16, ra + rw * 0.62];
  [rc[1], rc[2]].forEach(x => page.drawLine({ start: { x, y: y0 + 1.1 }, end: { x, y: y1 - 1.1 }, thickness: 0.5, color: HAIR }));
  ['Rev', 'Description', 'Date'].forEach((h, i) => drawText(page, h.toUpperCase(), rc[i] + 1 * MM, y1 - head + 1.4 * MM, 5.2, fontBold, NAVY, (i === 2 ? rb : rc[i + 1]) - rc[i] - 2 * MM));
  const rowH = r3 / 2;
  hLine(ra, rb, y0 + r3, HAIR, 0.5); hLine(ra, rb, y0 + r3 * 2, HAIR, 0.5);
  const ry = y1 - head - rowH + (rowH - 6) / 2 + 0.5;
  drawText(page, tb.issue || 'A', rc[0] + 1.2 * MM, ry, 7, fontBold, black, rc[1] - rc[0] - 2 * MM);
  drawText(page, dwg.status || '', rc[1] + 1 * MM, ry, 7, font, black, rc[2] - rc[1] - 2 * MM);
  drawText(page, dwg.date || tb.date, rc[2] + 1 * MM, ry, 7, font, black, rb - rc[2] - 2 * MM);

  // 3 · Project / title / scale
  const [ja, jb] = [xs[2], xs[3]];
  const jw = jb - ja;
  const p1 = y0 + tbHeight * 0.62, p2 = y0 + tbHeight * 0.24;
  hLine(ja, jb, p1, HAIR, 0.5); hLine(ja, jb, p2, HAIR, 0.5);
  label('Project', ja, y1, jw); value(tb.projectName, ja, p1, jw, 9);
  label('Drawing title', ja, p1, jw); value((tb.drawingTitle || dwg.title).toUpperCase(), ja, p2, jw, 11, NAVY);
  const half = ja + jw / 2;
  page.drawLine({ start: { x: half, y: y0 + 1.1 }, end: { x: half, y: p2 }, thickness: 0.5, color: HAIR });
  drawText(page, 'SCALE', ja + pad, y0 + 2.2 * MM, 5.2, fontBold, gray);
  drawText(page, tb.scale || '1:100', ja + pad + 9 * MM, y0 + 2 * MM, 8, fontBold, black, jw / 2 - 11 * MM);
  drawText(page, 'DATE', half + pad, y0 + 2.2 * MM, 5.2, fontBold, gray);
  drawText(page, dwg.date || tb.date, half + pad + 8 * MM, y0 + 2 * MM, 8, fontBold, black, jw / 2 - 10 * MM);

  // 4 · Job / sheet / revision
  const [ka, kb] = [xs[3], xs[4]];
  hLine(ka, kb, y0 + r3, HAIR, 0.5); hLine(ka, kb, y0 + r3 * 2, HAIR, 0.5);
  ([['Job no.', tb.jobNo], ['Sheet', tb.sheetNo || ''], ['Revision', tb.issue]] as const).forEach(([l, v], i) => {
    const top = y1 - r3 * i;
    label(l, ka, top, kb - ka); value(v, ka, top - r3, kb - ka, 8.5);
  });

  // 5 · Drawing number (big)
  const [da, db] = [xs[4], xs[5]];
  const dw = db - da;
  label('Drawing no.', da, y1, dw);
  let ns = 22;
  const num = dwg.number || '—';
  while (ns > 10 && fontBold.widthOfTextAtSize(num, ns) > dw - pad * 2) ns -= 1;
  page.drawText(num, { x: da + (dw - fontBold.widthOfTextAtSize(num, ns)) / 2, y: y0 + tbHeight * 0.42, size: ns, font: fontBold, color: NAVY });
  const stH = 5 * MM;
  const sc = statusColors(dwg.status || '');
  hLine(da, db, y0 + stH, HAIR, 0.5);
  const st = (dwg.status || '').toUpperCase();
  const sts = Math.min(7, (dw - 2 * MM) / Math.max(1, fontBold.widthOfTextAtSize(st, 1)));
  page.drawText(st, { x: da + (dw - fontBold.widthOfTextAtSize(st, sts)) / 2, y: y0 + (stH - sts * 0.7) / 2, size: sts, font: fontBold, color: sc.ink });

  // 6 · Company (navy band) + client
  const [ca, cb] = [xs[5], xs[6]];
  const cw = cb - ca;
  const cDiv = y0 + tbHeight * 0.38;
  hLine(ca, cb, cDiv, HAIR, 0.5);
  // Big logo on the left, company name + tagline beside it
  const lTop = y1 - 1.2 * MM;
  const lh = Math.max(6 * MM, lTop - (cDiv + 7 * MM));
  let tx: number;
  if (tb.logo) {
    const lwid = Math.min(cw * 0.42, lh * tb.logo.width / tb.logo.height);
    const lht = lwid * tb.logo.height / tb.logo.width;
    page.drawImage(tb.logo, { x: ca + pad, y: lTop - lht, width: lwid, height: lht });
    tx = ca + pad + lwid + 2 * MM;
  } else {
    const ws = 22;
    let wx = ca + pad;
    ([['w', SLATE], ['X', NAVY], ['p', SLATE]] as const).forEach(([ch, c]) => {
      page.drawText(ch, { x: wx, y: lTop - lh / 2 - ws * 0.3, size: ws, font: fontBold, color: c });
      wx += fontBold.widthOfTextAtSize(ch, ws);
    });
    tx = wx + 2 * MM;
  }
  const tw = cb - pad - tx;
  drawText(page, tb.companyName || 'wXp', tx, lTop - lh / 2, 9, fontBold, NAVY, tw);
  drawText(page, 'DRAFTING / QS / ESTIMATING / PM', tx, lTop - lh / 2 - 2.4 * MM, 4.2, fontBold, SLATE, tw);
  const contact = [tb.companyEmail, tb.companyPhone].filter(Boolean).join('  ·  ');
  if (contact) drawText(page, contact, ca + pad, cDiv + 4.2 * MM, 5, font, black, cw - pad * 2);
  drawText(page, `© ${tb.companyName || 'wXp'} · Do not scale · Verify all dimensions on site`, ca + pad, cDiv + 1.5 * MM, 3.8, font, SLATE, cw - pad * 2);
  label('Client', ca, cDiv, cw); value(tb.client, ca, y0, cw, 14, NAVY);

}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  color: ReturnType<typeof rgb>,
  maxWidth?: number,
) {
  if (!text) return;
  const limit = maxWidth ?? 200;
  const minSize = size * 0.75;
  let displayText = text;
  // Shrink up to 25% before cutting text off.
  while (font.widthOfTextAtSize(displayText, size) > limit && size > minSize) size -= 0.25;
  if (font.widthOfTextAtSize(displayText, size) > limit) {
    while (font.widthOfTextAtSize(displayText + '…', size) > limit && displayText.length > 0) {
      displayText = displayText.slice(0, -1);
    }
    displayText += '…';
  }
  page.drawText(displayText, { x, y, size, font, color });
}
