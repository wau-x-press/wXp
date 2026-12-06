import { useEffect, useState, RefObject } from 'react';
import { getDrawingImage } from '@/platform/api';

/* Shared, in-memory cache of full drawing images loaded through getDrawingImage (never a direct Drive URL). */
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

async function fetchOnce(fileId: string): Promise<string> {
  const r = await getDrawingImage({ driveFileId: fileId });
  if (!r.success || !r.base64) throw new Error('No preview available');
  return `data:${r.mimeType};base64,${r.base64}`;
}

export function loadDrawingImage(fileId: string): Promise<string> {
  const hit = cache.get(fileId);
  if (hit) return Promise.resolve(hit);
  let p = inflight.get(fileId);
  if (!p) {
    // One automatic retry before giving up
    p = fetchOnce(fileId)
      .catch(() => new Promise<string>(res => setTimeout(res, 1200)).then(() => fetchOnce(fileId)))
      .then(url => { cache.set(fileId, url); return url; })
      .finally(() => inflight.delete(fileId));
    inflight.set(fileId, p);
  }
  return p;
}

export type DrawingImageStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Loads a Drive drawing once its sheet is near the visible area (also when jumped to via sheet navigation). */
export function useDrawingImage(fileId: string | undefined, ref: RefObject<HTMLElement>) {
  const [src, setSrc] = useState<string | undefined>(() => (fileId ? cache.get(fileId) : undefined));
  const [status, setStatus] = useState<DrawingImageStatus>(() => (fileId && cache.has(fileId) ? 'ready' : 'idle'));
  const [visible, setVisible] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    // root: null watches the real viewport, so CSS-scaled scroll containers and programmatic scrolls both trigger it
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setVisible(true); }, { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, visible]);

  useEffect(() => {
    if (!fileId) { setSrc(undefined); setStatus('idle'); return; }
    const hit = cache.get(fileId);
    if (hit) { setSrc(hit); setStatus('ready'); return; }
    if (!visible) return;
    let alive = true;
    setStatus('loading');
    loadDrawingImage(fileId)
      .then(url => { if (alive) { setSrc(url); setStatus('ready'); } })
      .catch(() => { if (alive) setStatus('error'); });
    return () => { alive = false; };
  }, [fileId, visible, attempt]);

  return { src, status, retry: () => { if (fileId) cache.delete(fileId); setSrc(undefined); setAttempt(a => a + 1); } };
}
