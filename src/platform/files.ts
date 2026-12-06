/**
 * Local file store (replaces Zite uploads). Blobs live in IndexedDB 'files', each stored ONCE.
 * State only holds the URL `wxp-files/<id>` (relative, so it survives moving between localhost,
 * a hosted site, Electron and Capacitor). The service worker answers that URL from IndexedDB.
 * If no service worker controls the page yet, `resolveFileUrl` falls back to a blob: URL.
 */
import { idbGet, idbPut, idbDelete, idbKeys } from './idb';

export const FILE_URL_PREFIX = 'wxp-files/';

export interface StoredFile { blob: Blob; name: string; type: string; size: number; createdAt: string; hash?: string }

export const isLocalFileUrl = (u: unknown): u is string => typeof u === 'string' && u.startsWith(FILE_URL_PREFIX);
export const fileIdFromUrl = (u: string) => u.slice(FILE_URL_PREFIX.length).split(/[?#]/)[0];
export const urlForFileId = (id: string) => FILE_URL_PREFIX + id;

async function sha1(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-1', buf);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Save a file; identical content is stored once (same id returned). */
export async function saveFile(file: Blob, name?: string): Promise<{ id: string; url: string }> {
  const buf = await file.arrayBuffer();
  const id = await sha1(buf);
  if (!(await idbGet('files', id))) {
    const rec: StoredFile = {
      blob: new Blob([buf], { type: file.type || 'application/octet-stream' }),
      name: name || (file as File).name || id.slice(0, 8),
      type: file.type || 'application/octet-stream', size: file.size, createdAt: new Date().toISOString(), hash: id,
    };
    await idbPut('files', id, rec);
  }
  return { id, url: urlForFileId(id) };
}

export const getFile = (id: string) => idbGet<StoredFile>('files', id);
export const deleteFile = (id: string) => idbDelete('files', id);
export const listFileIds = () => idbKeys('files');

/** Fetch the Blob behind a stored URL (works with or without the service worker). */
export async function blobForUrl(url: string): Promise<Blob | null> {
  if (isLocalFileUrl(url)) return (await getFile(fileIdFromUrl(url)))?.blob ?? null;
  try { const r = await fetch(url); return r.ok ? await r.blob() : null; } catch { return null; }
}

const objectUrls = new Map<string, string>();
/** A URL an <img>/<iframe> can load right now, even before the service worker has taken control. */
export async function resolveFileUrl(url: string): Promise<string> {
  if (!isLocalFileUrl(url)) return url;
  if (navigator.serviceWorker?.controller) return url;
  const hit = objectUrls.get(url);
  if (hit) return hit;
  const b = await blobForUrl(url);
  if (!b) return url;
  const o = URL.createObjectURL(b);
  objectUrls.set(url, o);
  return o;
}
