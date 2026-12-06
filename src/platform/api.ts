/**
 * Replacement for the old `zitejs/api` server endpoints. Same function names and call shapes, so the
 * lifted components keep working; each one is re-implemented in the browser in its own build step:
 *   step 5  PDF endpoints (generate*Pdf, mergeFinalPackage, countPdfPages) -> print-to-PDF + pdf-lib
 *   step 6  Drive endpoints (backup/archive/restore/list/save package)    -> local folder (File System Access)
 *   step 5  Drawing endpoints (getDrawingImage, uploadDrawingToDrive, generateThumbnail, upload3dDraft) -> IndexedDB files
 * Until then they reject with a clear message instead of failing silently.
 */
export class NotYetAvailableError extends Error {
  constructor(feature: string, step: number) {
    super(`[NOT_YET_AVAILABLE] ${feature} is being rebuilt for the standalone app (build step ${step}).`);
    this.name = 'NotYetAvailableError';
  }
}
const todo = (feature: string, step: number) => async (_input?: any): Promise<any> => { throw new NotYetAvailableError(feature, step); };

// ── PDF (step 5) — all built in the browser: pdf-lib for composed PDFs, html2canvas + pdf-lib for HTML pages
export const generateGenericPdf = async (input: { html: string; fileName: string }): Promise<{ url: string; fileName: string }> =>
  (await import('./pdf/renderHtml')).renderHtmlToPdf((await import('./pdf/inkBlack')).inkBlack(input.html), input.fileName);
export const generateTaxInvoicePdf = async (input: any): Promise<{ url: string; fileName: string }> => (await import('./pdf/taxInvoice')).generateTaxInvoicePdf(input);
export const generateRentInvoicePdf = async (input: any): Promise<{ url: string; fileName: string }> => (await import('./pdf/rentInvoice')).generateRentInvoicePdf(input);
export const generateDrawingPdf = async (input: any): Promise<{ success: boolean; pdfBase64: string; message: string }> => (await import('./pdf/drawingPdf')).generateDrawingPdf(input);
export const generate3dDraftPdf = async (input: any): Promise<{ url: string }> => (await import('./pdf/draft3d')).generate3dDraftPdf(input);
export const mergeFinalPackage = async (input: any): Promise<{ pdfBase64: string; pageCount: number; bytes: number }> => (await import('./pdf/merge')).mergeFinalPackage(input);
export const countPdfPages = async (input: any): Promise<{ counts: number[] }> => (await import('./pdf/count')).countPdfPages(input);

// ── Drawings / files (step 5) — files live in IndexedDB; "driveFileId" is now "local:<file id>"
export const getDrawingImage = async (input: { driveFileId: string }): Promise<{ success: boolean; base64: string; mimeType: string }> => {
  const { drawingPreview, bytesToB64 } = await import('./drawingFiles');
  const { blob, mimeType } = await drawingPreview(input.driveFileId);
  return { success: true, base64: bytesToB64(new Uint8Array(await blob.arrayBuffer())), mimeType };
};
export const generateThumbnail = async (input: { driveFileId: string }): Promise<{ success: boolean; thumbnailUrl: string }> => {
  const { drawingPreview } = await import('./drawingFiles');
  const { saveFile } = await import('./files');
  const { blob } = await drawingPreview(input.driveFileId, { maxSide: 600, type: 'image/jpeg' });
  return { success: true, thumbnailUrl: (await saveFile(blob, 'thumbnail.jpg')).url };
};
/** The file is already stored on this device; this just tags it as a stored drawing. */
export const uploadDrawingToDrive = async (input: { fileUrl: string; [k: string]: any }): Promise<{ success: boolean; driveFileId: string; thumbnailUrl?: string }> => {
  const { fileIdFromUrl, isLocalFileUrl } = await import('./files');
  const { localDrawingId } = await import('./drawingFiles');
  if (!isLocalFileUrl(input.fileUrl)) return { success: false, driveFileId: '' };
  return { success: true, driveFileId: localDrawingId(fileIdFromUrl(input.fileUrl)) };
};
/** 3D draft pictures are already kept on this device, so there is nothing more to store. */
export const upload3dDraft = async (_input?: any): Promise<{ success: boolean; driveFileId: string; thumbnailUrl: string }> => ({ success: false, driveFileId: '', thumbnailUrl: '' });
export const listDriveDrawings = async (_input?: any): Promise<ListDriveDrawingsOutputType> => ({ files: [] });

// ── Backups (step 6) — the "Drive" names are kept so the lifted screens work; everything goes to the linked wXp folder
export const backupToDrive = async (i: { fileUrl: string }) => (await import('./folderBackup')).backup(i.fileUrl);
export const archiveToDrive = async (i: { fileUrl: string; [k: string]: any }) => (await import('./folderBackup')).archive(i.fileUrl);
export const checkDriveBackup = async (_i?: any) => (await import('./folderBackup')).latest();
export const restoreFromDrive = async (_i?: any) => (await import('./folderBackup')).restoreLatest();
export const listDriveArchives = async (_i?: any) => (await import('./folderBackup')).listArchives();
export const restoreArchive = async (i: { fileId: string }) => (await import('./folderBackup')).restoreArchiveFile(i.fileId);
/** The header status dot polls this: "connected" = the wXp folder is linked and writable right now. */
export const driveStatus = async (_input?: any): Promise<{ connected: boolean; email?: string; latestBackup?: { name: string; modifiedTime: string }; error?: string }> => {
  const ws = await import('./workspace');
  const info = await ws.workspaceInfo();
  if (!info.ready) return { connected: false, error: info.name ? 'The wXp folder needs your OK again — File ▸ Projects folder… ▸ Allow access.' : 'No wXp folder linked yet — File ▸ Projects folder…' };
  const f = await ws.readIn('Backups', 'wXp-Backup.json.gz');
  return { connected: true, email: info.name, ...(f ? { latestBackup: { name: f.name, modifiedTime: new Date(f.lastModified).toISOString() } } : {}) };
};

/** Saves the Final Package into <projects folder>/<Project>/Final (previous copy kept in Final/Previous, last 3). */
export const savePackageToDrive = async (input: { fileUrl?: string; projectName: string; checkOnly?: boolean }): Promise<any> => {
  const ws = await import('./workspace');
  const name = `${ws.safeFolderName(input.projectName)}.pdf`;
  const dir = await ws.projectDir(input.projectName, 'Final', true, true);
  if (!dir) throw new Error('No wXp folder linked yet — choose one under File ▸ Projects folder…');
  let existing: File | null = null;
  try { existing = await (await dir.getFileHandle(name)).getFile(); } catch { /* none yet */ }
  if (input.checkOnly) return { success: true, exists: !!existing, existingModified: existing ? new Date(existing.lastModified).toISOString() : undefined, link: '', folderPath: '', backups: 0 };
  const { blobForUrl } = await import('./files');
  const blob = input.fileUrl ? await blobForUrl(input.fileUrl) : null;
  if (!blob) throw new Error('The finished PDF could not be read.');
  let backups = 0;
  if (existing) {
    const stamp = new Date(existing.lastModified).toISOString().slice(0, 16).replace(/[T:]/g, '-');
    await ws.writeProjectFile(input.projectName, 'Final/Previous', name.replace(/\.pdf$/, ` - ${stamp}.pdf`), existing);
    const prev = await ws.projectDir(input.projectName, 'Final/Previous', false);
    const list: [string, any][] = [];
    for await (const [n, h] of prev.entries()) if (h.kind === 'file') list.push([n, h]);
    list.sort((a, b) => b[0].localeCompare(a[0]));
    for (const [n] of list.slice(3)) await prev.removeEntry(n).catch(() => {});
    backups = Math.min(3, list.length);
  }
  const path = await ws.writeProjectFile(input.projectName, 'Final', name, blob);
  return { success: true, exists: !!existing, link: '', folderPath: path ? path.replace(/\/[^/]*$/, '') : '', backups };
};

// ── Types the lifted code imports (tightened when each endpoint is rebuilt)
export type GenerateDrawingPdfInputType = any;
export type ListDriveDrawingsOutputType = any;
