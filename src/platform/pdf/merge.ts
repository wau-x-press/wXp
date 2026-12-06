import { z } from 'zod';
import { blobForUrl } from '../files';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

const NAVY = rgb(0.118, 0.227, 0.373);
const GOLD = rgb(0.788, 0.635, 0.153);

/** One colour per document — mirrored by SECTION_COLORS in components/PackagePages.tsx. */
function sectionColor(label: string) {
  const l = label.toLowerCase();
  if (l.includes('transmittal')) return rgb(0.29, 0.33, 0.39);
  if (l.includes('3d')) return rgb(0.43, 0.25, 0.6);
  if (l.includes('drawing')) return rgb(0.12, 0.42, 0.62);
  if (l.includes('summary')) return rgb(0.06, 0.46, 0.43);
  if (l.includes('bill') || l.includes('boq')) return NAVY;
  if (l.includes('material')) return rgb(0.7, 0.33, 0.1);
  if (l.includes('timber')) return rgb(0.3, 0.45, 0.13);
  if (l.includes('invoice')) return GOLD;
  return NAVY;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}


export async function mergeFinalPackage(input: any): Promise<any> {
    const out = await PDFDocument.create();
    const labels: string[] = [];
    for (const part of input.parts) {
      let bytes: Uint8Array;
      if (part.base64) bytes = b64ToBytes(part.base64);
      else if (part.url) {
        const blob = await blobForUrl(part.url);
        if (!blob) throw new Error(`Could not load ${part.label}`);
        bytes = new Uint8Array(await blob.arrayBuffer());
      } else continue;
      let src: PDFDocument;
      try { src = await PDFDocument.load(bytes, { ignoreEncryption: true }); }
      catch { throw new Error(`${part.label} is not a valid PDF — try regenerating it`); }
      const srcPages = src.getPages();
      const embedded = await out.embedPages(srcPages);
      embedded.forEach((ep, j) => {
        // Shrink each sheet into a frame so the shared header/footer never covers its content.
        const { width, height } = srcPages[j].getSize();
        const k = Math.max(0.8, Math.min(1.6, width / 595));
        const cover = part.label === 'Cover Page' || /invoice/i.test(part.label); // full-bleed: no shrink frame
        const bottom = cover ? 0 : 16 * k, tab = cover ? 0 : 11 * k;
        const s = Math.min(1, (height - bottom) / height, (width - tab * 2) / width);
        const page = out.addPage([width, height]);
        page.drawPage(ep, { x: (width - width * s) / 2, y: bottom + (height - bottom - height * s), width: width * s, height: height * s });
        labels.push(part.label.replace(/[–—]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, ""));
      });
    }
    const font = await out.embedFont(StandardFonts.Helvetica);
    const bold = await out.embedFont(StandardFonts.HelveticaBold);
    const total = out.getPageCount();
    // Standard PDF fonts only cover basic Latin — swap anything else so drawing text never throws.
    const safe = (s: string) => s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
    const project = safe(input.projectName || 'Untitled Project').slice(0, 80) || 'Untitled Project';
    const proof = input.mode === 'proof';
    const GREY = rgb(0.22, 0.25, 0.31);
    out.getPages().forEach((page, i) => {
      const { width, height } = page.getSize();
      const k = Math.max(0.8, Math.min(1.6, width / 595)); // scale stamp to page width (A4 = 1)
      const label = labels[i] || '';
      if (label === 'Cover Page') return; // the cover stays clean, full-bleed
      const color = sectionColor(label);
      const fs = 6 * k, m = 16 * k;
      // Thumb-index tab on the right edge: each section sits lower, so the edge of the pile shows where each starts.
      const ORDER = ['transmittal', '3d', 'drawing', 'summary', 'bill', 'material', 'timber', 'invoice'];
      const si = Math.max(0, ORDER.findIndex(s => label.toLowerCase().includes(s)));
      const zone = height * 0.76, tabH = Math.min(zone / ORDER.length, 120 * k), tabW = 9 * k;
      const ty = height * 0.88 - (si + 1) * tabH;
      page.drawRectangle({ x: width - tabW, y: ty + 1, width: tabW, height: tabH - 2, color });
      let tl = label.toUpperCase(); let ts = 5 * k;
      // Shrink the text to fit the tab before ever cutting it off (landscape pages have shorter tabs).
      while (ts > 3.2 * k && bold.widthOfTextAtSize(tl, ts) > tabH - 8 * k) ts -= 0.2 * k;
      while (tl.length > 3 && bold.widthOfTextAtSize(tl, ts) > tabH - 8 * k) tl = tl.slice(0, -1);
      const tw = bold.widthOfTextAtSize(tl, ts);
      page.drawText(tl, { x: width - tabW / 2 + ts * 0.35, y: ty + tabH / 2 - tw / 2, size: ts, font: bold, color: rgb(1, 1, 1), rotate: degrees(90) });
      // Quiet footer: hairline, project left, section + page right.
      // Invoices are full-bleed with their own branded footer band — stamping over it looks broken.
      if (/invoice/i.test(label)) return;
      const sheets = labels.filter(l => l === label).length;
      const sheet = labels.slice(0, i + 1).filter(l => l === label).length;
      page.drawRectangle({ x: m, y: 13 * k, width: width - 2 * m, height: 0.4 * k, color: rgb(0.85, 0.87, 0.9) });
      page.drawText(`wXp  ·  ${project}`, { x: m, y: 6 * k, size: fs, font, color: GREY });
      const pg = `${i + 1} / ${total}`;
      const sec = `${label}${sheets > 1 ? `  ${sheet}/${sheets}` : ''}     `;
      const pw = bold.widthOfTextAtSize(pg, fs);
      page.drawText(pg, { x: width - m - pw, y: 6 * k, size: fs, font: bold, color: NAVY });
      page.drawText(sec, { x: width - m - pw - font.widthOfTextAtSize(sec, fs), y: 6 * k, size: fs, font, color });
      if (proof) {
        const wm = 'DRAFT – not for issue'.replace('–', '-');
        const size = Math.min(width, height) / 9;
        const tw = bold.widthOfTextAtSize(wm, size);
        const ang = Math.atan2(height, width);
        page.drawText(wm, {
          x: width / 2 - (tw / 2) * Math.cos(ang) + (size / 3) * Math.sin(ang),
          y: height / 2 - (tw / 2) * Math.sin(ang) - (size / 3) * Math.cos(ang),
          size, font: bold, color: rgb(0.85, 0.2, 0.2), opacity: 0.12, rotate: degrees((ang * 180) / Math.PI),
        });
      }
    });
    out.setTitle(`${project} — Final Package`);
    out.setProducer('wXp');
    const bytes = await out.save({ useObjectStreams: true });
    return { pdfBase64: bytesToB64(bytes), pageCount: total, bytes: bytes.length };
}
