/**
 * One-time rescue of images that still point at Zite's hosting (https://uploads.zite.com/...):
 * signatures, cover/poster photos, sketches, drawing thumbnails. Each is downloaded by the browser,
 * stored once in IndexedDB, and every reference in the saved data is rewritten to `wxp-files/<id>`.
 * Links that no longer answer are left untouched and listed, so nothing is ever lost by running it.
 */
import { kv, flushNow } from './kv';
import { saveFile } from './files';

export const REMOTE_IMAGE_RE = /https:\/\/uploads\.zite\.com\/[^"\\\s]+/g;

/** All distinct Zite upload URLs currently referenced anywhere in saved data. */
export function scanRemoteImages(): string[] {
  const found = new Set<string>();
  for (const key of kv.keys()) {
    const v = kv.getItem(key);
    if (v) for (const m of v.matchAll(REMOTE_IMAGE_RE)) found.add(m[0]);
  }
  return [...found];
}

export interface RescueResult { saved: number; failed: { url: string; reason: string }[]; rewrittenKeys: number }

const nameFromUrl = (u: string) => decodeURIComponent(u.split('/').pop()?.split('?')[0] || 'image');

export async function rescueRemoteImages(
  onProgress?: (done: number, total: number, url: string) => void,
  fetcher: typeof fetch = fetch,
): Promise<RescueResult> {
  const urls = scanRemoteImages();
  const map = new Map<string, string>();
  const failed: RescueResult['failed'] = [];
  let done = 0;
  for (const url of urls) {
    try {
      const r = await fetcher(url, { mode: 'cors', cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      if (!blob.size) throw new Error('empty file');
      map.set(url, (await saveFile(blob, nameFromUrl(url))).url);
    } catch (e) {
      failed.push({ url, reason: e instanceof Error ? e.message : String(e) });
    }
    onProgress?.(++done, urls.length, url);
  }
  const rewrittenKeys = await applyUrlMap(map);
  return { saved: map.size, failed, rewrittenKeys };
}

/** Replace every reference to each old URL with its new local URL, in all saved data. */
async function applyUrlMap(map: Map<string, string>): Promise<number> {
  let rewrittenKeys = 0;
  if (map.size) {
    for (const key of kv.keys()) {
      const v = kv.getItem(key);
      if (!v || !v.includes('uploads.zite.com')) continue;
      let out = v;
      for (const [from, to] of map) if (out.includes(from)) out = out.split(from).join(to);
      if (out !== v) { kv.setItem(key, out); rewrittenKeys++; }
    }
    await flushNow();
  }
  return rewrittenKeys;
}

/** Names a picture could have on the user's disk: the stored name, or the original name after Zite's random prefix. */
function candidateNames(url: string): string[] {
  const seg = nameFromUrl(url).toLowerCase();
  const i = seg.indexOf('_');
  return i > 0 ? [seg, seg.slice(i + 1)] : [seg];
}

/**
 * Fallback when the browser may not download a link (Zite's server blocks other sites): the user
 * saves the pictures by hand (open link ▸ Save image as…) and adds them here. Files are matched to
 * remaining Zite links by file name — either exactly as saved from the link, or the original name.
 */
export async function rescueFromFiles(files: File[]): Promise<{ matched: number; unmatched: string[]; rewrittenKeys: number }> {
  const urls = scanRemoteImages();
  const map = new Map<string, string>();
  const unmatched: string[] = [];
  for (const f of files) {
    // browsers add " (1)" when a name already exists
    const name = f.name.toLowerCase().replace(/ \(\d+\)(?=\.[a-z0-9]+$)/, '');
    const hits = urls.filter(u => !map.has(u) && candidateNames(u).includes(name));
    if (!hits.length) { unmatched.push(f.name); continue; }
    const local = (await saveFile(f, f.name)).url;
    for (const u of hits) map.set(u, local);
  }
  const rewrittenKeys = await applyUrlMap(map);
  return { matched: map.size, unmatched, rewrittenKeys };
}
