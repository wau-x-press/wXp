/**
 * Drawing files, stored locally. A register entry that has a file gets
 *   fileUrl     = wxp-files/<id>        (the PDF/image itself, kept once in IndexedDB)
 *   driveFileId = local:<id>            (the old field name is kept so every lifted screen keeps working)
 * Drawings from the Zite era still carry a real Google Drive id; those have no file here until re-linked.
 */
import { getFile, saveFile, urlForFileId } from './files';
import { rasterizePdf } from './pdfRaster';

export const LOCAL_PREFIX = 'local:';
export const isLocalDrawingId = (id?: string): id is string => !!id && id.startsWith(LOCAL_PREFIX);
export const localDrawingId = (fileId: string) => LOCAL_PREFIX + fileId;

export const bytesToB64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const isPdfName = (n: string, type = '') => /pdf/i.test(type) || /\.pdf$/i.test(n);

export async function storeDrawingFile(file: Blob, name: string) {
  const { id, url } = await saveFile(file, name);
  return { fileUrl: url, driveFileId: localDrawingId(id), fileType: (isPdfName(name, file.type) ? 'pdf' : 'image') as 'pdf' | 'image', fileId: id };
}

export async function drawingPreview(driveFileId: string, opts: { maxSide?: number; type?: 'image/png' | 'image/jpeg' } = {}) {
  if (!isLocalDrawingId(driveFileId)) throw new Error('This drawing is not saved on this device yet — link it from your drawings folder.');
  const f = await getFile(driveFileId.slice(LOCAL_PREFIX.length));
  if (!f) throw new Error('The drawing file is missing from this device — link it again.');
  if (isPdfName(f.name, f.type)) {
    const r = await rasterizePdf(new Uint8Array(await f.blob.arrayBuffer()), { maxSide: opts.maxSide ?? 2200, type: opts.type ?? 'image/png' });
    return { blob: r.blob, mimeType: r.blob.type };
  }
  return { blob: f.blob, mimeType: f.type || 'image/png' };
}

/* ---------- matching a folder of files to the register ---------- */

const STOP = new Set(['W', 'WITH', 'TO', 'THE', 'AND', 'OF', 'FOR']);
const tokens = (s: string) => s.toUpperCase().replace(/&/g, ' ').split(/[^A-Z0-9]+/).filter(t => t && !STOP.has(t));
const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a) || a.endsWith(b) || b.endsWith(a)));
/** The part of a file name that describes the drawing: after the last " - " (ignores "Project - FINAL (PRINT) - v2026-A3 - "). */
export const drawingNamePart = (fileName: string) => {
  const base = fileName.replace(/\.[a-z0-9]+$/i, '');
  const parts = base.split(/\s+-\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : base;
};
export function similarity(a: string, b: string) {
  const A = [...new Set(tokens(a))], B = [...new Set(tokens(b))];
  if (!A.length || !B.length) return 0;
  const hit = A.filter(x => B.some(y => same(x, y))).length;
  return (2 * hit) / (A.length + B.length);
}

export interface RegisterRow { id: string; number: string; title: string }
/** Best one-to-one match of files to register rows. Sheet numbers in a file name (A03) win; otherwise the title decides. */
export function matchDrawingFiles(rows: RegisterRow[], files: { name: string }[]): Record<string, number> {
  const pairs: { r: number; f: number; s: number }[] = [];
  rows.forEach((row, r) => files.forEach((file, f) => {
    const num = row.number?.trim().toUpperCase();
    const hasNum = !!num && new RegExp(`(^|[^A-Z0-9])${num.replace(/[^A-Z0-9]/g, '')}([^A-Z0-9]|$)`).test(file.name.toUpperCase().replace(/[-_ ]/g, ' ').replace(/\s+/g, ' ') + ' ') && /\d/.test(num) && num.length >= 3;
    const s = (hasNum ? 2 : 0) + similarity(row.title, drawingNamePart(file.name));
    if (s >= 0.5) pairs.push({ r, f, s });
  }));
  pairs.sort((a, b) => b.s - a.s);
  const usedR = new Set<number>(), usedF = new Set<number>(), out: Record<string, number> = {};
  for (const p of pairs) { if (usedR.has(p.r) || usedF.has(p.f)) continue; usedR.add(p.r); usedF.add(p.f); out[rows[p.r].id] = p.f; }
  return out;
}

export { urlForFileId };
